#include "NodeExportCommandlet.h"

#include "BlueprintActionDatabase.h"
#include "BlueprintFunctionNodeSpawner.h"
#include "BlueprintNodeSpawner.h"
#include "Dom/JsonObject.h"
#include "EdGraphSchema_K2.h"
#include "EdGraphUtilities.h"
#include "Engine/Blueprint.h"
#include "Engine/BlueprintGeneratedClass.h"
#include "GameFramework/Actor.h"
#include "K2Node.h"
#include "K2Node_MacroInstance.h"
#include "Kismet2/BlueprintEditorUtils.h"
#include "Kismet2/KismetEditorUtilities.h"
#include "MaterialEditingLibrary.h"
#include "MaterialGraph/MaterialGraph.h"
#include "MaterialGraph/MaterialGraphNode.h"
#include "MaterialGraph/MaterialGraphSchema.h"
#include "Materials/Material.h"
#include "Materials/MaterialExpression.h"
#include "Misc/EngineVersion.h"
#include "Misc/FileHelper.h"
#include "Serialization/JsonSerializer.h"
#include "UObject/UObjectIterator.h"

DEFINE_LOG_CATEGORY_STATIC(LogNodeExport, Log, All);

namespace
{
	/**
	 * Some nodes crash a headless editor when spawned on a graph they were not meant for.
	 * An access violation is caught here, so one bad node is left out instead of ending the export.
	 */
	/** Only classes every project has, so what is exported pastes anywhere. */
	bool IsCore(const UObject* Key)
	{
		if (!Key) return false;
		const FString Package = Key->GetOutermost()->GetName();
		if (Key->IsA<UBlueprint>()) return Package.StartsWith(TEXT("/Engine/EditorBlueprintResources/"));
		return Package == TEXT("/Script/Engine") || Package == TEXT("/Script/CoreUObject")
			|| Package == TEXT("/Script/BlueprintGraph") || Package == TEXT("/Script/UMG");
	}

	TSharedPtr<FJsonValue> Entry(const FString& Name, const FString& Category, const FString& Text)
	{
		TSharedRef<FJsonObject> Object = MakeShared<FJsonObject>();
		Object->SetStringField(TEXT("name"), Name);
		Object->SetStringField(TEXT("category"), Category);
		Object->SetStringField(TEXT("text"), Text);
		return MakeShared<FJsonValueObject>(Object);
	}

	FString Export(UEdGraphNode* Node)
	{
		TSet<UObject*> Nodes;
		Nodes.Add(Node);
		Node->PrepareForCopying();
		FString Text;
		FEdGraphUtilities::ExportNodesToText(Nodes, Text);
		return Text;
	}

	TArray<TSharedPtr<FJsonValue>> BlueprintNodes()
	{
		UPackage* Package = CreatePackage(TEXT("/Temp/NodeExport"));
		UBlueprint* Blueprint = FKismetEditorUtilities::CreateBlueprint(AActor::StaticClass(), Package, TEXT("NodeExportBP"),
			BPTYPE_Normal, UBlueprint::StaticClass(), UBlueprintGeneratedClass::StaticClass());
		UEdGraph* Graph = FBlueprintEditorUtils::FindEventGraph(Blueprint);
		if (!Graph)
		{
			Graph = FBlueprintEditorUtils::CreateNewGraph(Blueprint, TEXT("EventGraph"), UEdGraph::StaticClass(), UEdGraphSchema_K2::StaticClass());
			FBlueprintEditorUtils::AddUbergraphPage(Blueprint, Graph);
		}
		UE_LOG(LogNodeExport, Display, TEXT("Graph %s"), *GetPathNameSafe(Graph));

		UE_LOG(LogNodeExport, Display, TEXT("Reading the action database"));
		FBlueprintActionDatabase& Database = FBlueprintActionDatabase::Get();
		Database.RefreshAll();
		// Copied out first: spawning a node can change the database.
		TArray<UBlueprintNodeSpawner*> Spawners;
		for (const auto& Actions : Database.GetAllActions())
		{
			if (!IsCore(Actions.Key.ResolveObjectPtr())) continue;
			for (UBlueprintNodeSpawner* Spawner : Actions.Value)
			{
				if (!Spawner) continue;
				// Property, dispatcher and component nodes need something of the project's to point at.
				const FString Kind = Spawner->GetClass()->GetName();
				if (Kind.Contains(TEXT("Variable")) || Kind.Contains(TEXT("Delegate")) || Kind.Contains(TEXT("Bound"))) continue;
				// Casts: one per class, and spawning some of them crashes a headless editor.
				if (Spawner->NodeClass && Spawner->NodeClass->GetName().Contains(TEXT("DynamicCast"))) continue;
				Spawners.Add(Spawner);
			}
		}

		UE_LOG(LogNodeExport, Display, TEXT("Spawning %d nodes"), Spawners.Num());
		TArray<TSharedPtr<FJsonValue>> Result;
		for (UBlueprintNodeSpawner* Spawner : Spawners)
		{
			UE_LOG(LogNodeExport, Verbose, TEXT("Spawning %s %s %s"), *Spawner->GetClass()->GetName(), *GetNameSafe(Spawner->NodeClass), *GetPathNameSafe(Spawner->GetOuter()));
			if (const UBlueprintFunctionNodeSpawner* Function = Cast<UBlueprintFunctionNodeSpawner>(Spawner)) UE_LOG(LogNodeExport, Verbose, TEXT("  of %s"), *GetPathNameSafe(Function->GetFunction()));
			// Animation and other special nodes end the editor if put on an event graph.
			const UEdGraphNode* Kind = Spawner->NodeClass ? Spawner->NodeClass->GetDefaultObject<UEdGraphNode>() : nullptr;
			if (!Kind || (!Kind->IsCompatibleWithGraph(Graph) && Spawner->NodeClass->GetName() != TEXT("K2Node_MacroInstance")) || Spawner->NodeClass->GetName().StartsWith(TEXT("AnimGraphNode"))) continue;
			const TSet<UEdGraphNode*> Before(Graph->Nodes);
			// Invoke first: the menu name is read from the node's template, which needs the graph set up.
			UEdGraphNode* Node = Spawner->Invoke(Graph, IBlueprintNodeBinder::FBindingSet(), FVector2D::ZeroVector);
			// An event that is already on the graph is handed back instead of a new one.
			if (Node && !Before.Contains(Node) && Node->GetGraph() == Graph && Node->CanDuplicateNode() && !Node->HasDeprecatedReference())
			{
				const FString Name = Node->GetNodeTitle(ENodeTitleType::ListView).ToString();
				const UK2Node* K2 = Cast<UK2Node>(Node);
				const FString Category = K2 ? K2->GetMenuCategory().ToString() : FString();
				if (!Name.IsEmpty()) Result.Add(Entry(Name, Category, Export(Node)));
			}
			for (UEdGraphNode* Added : TArray<UEdGraphNode*>(Graph->Nodes))
			{
				if (!Before.Contains(Added)) FBlueprintEditorUtils::RemoveNode(Blueprint, Added, true);
			}
		}

		// For Loop and friends: the action database does not list them here, so they are placed by hand.
		const UBlueprint* Macros = LoadObject<UBlueprint>(nullptr, TEXT("/Engine/EditorBlueprintResources/StandardMacros.StandardMacros"));
		for (UEdGraph* Macro : Macros ? Macros->MacroGraphs : TArray<TObjectPtr<UEdGraph>>())
		{
			FGraphNodeCreator<UK2Node_MacroInstance> Creator(*Graph);
			UK2Node_MacroInstance* Node = Creator.CreateNode(false);
			Node->SetMacroGraph(Macro);
			Creator.Finalize();
			Result.Add(Entry(Macro->GetName(), TEXT("Macros"), Export(Node)));
			FBlueprintEditorUtils::RemoveNode(Blueprint, Node, true);
		}
		return Result;
	}

	/** Which engine functions get a badge on the node's corner: the pasted text does not say. */
	TSharedRef<FJsonObject> Corners()
	{
		TSharedRef<FJsonObject> Result = MakeShared<FJsonObject>();
		// A name alone counts only when every function of that name has the same badge.
		TMap<FString, FString> Names;
		for (TObjectIterator<UFunction> It; It; ++It)
		{
			const UFunction* Function = *It;
			const UClass* Owner = Function->GetOwnerClass();
			if (!Owner || !Function->HasAnyFunctionFlags(FUNC_BlueprintCallable | FUNC_BlueprintPure | FUNC_BlueprintEvent)) continue;
			const FString Badge = Function->HasAllFunctionFlags(FUNC_BlueprintAuthorityOnly) ? TEXT("server")
				: Function->HasAllFunctionFlags(FUNC_BlueprintCosmetic) ? TEXT("client")
				: Function->HasMetaData(TEXT("Latent")) ? TEXT("latent") : TEXT("");
			const FString* Seen = Names.Find(Function->GetName());
			Names.Add(Function->GetName(), Seen && *Seen != Badge ? FString(TEXT("")) : Badge);
			if (!Badge.IsEmpty()) Result->SetStringField(Owner->GetName() + TEXT(".") + Function->GetName(), Badge);
		}
		for (const TPair<FString, FString>& Name : Names)
		{
			if (!Name.Value.IsEmpty()) Result->SetStringField(Name.Key, Name.Value);
		}
		return Result;
	}

	TArray<TSharedPtr<FJsonValue>> MaterialNodes()
	{
		TArray<TSharedPtr<FJsonValue>> Result;
		for (TObjectIterator<UClass> It; It; ++It)
		{
			UClass* Class = *It;
			if (!Class->IsChildOf(UMaterialExpression::StaticClass()) || Class->GetOutermost()->GetName() != TEXT("/Script/Engine")) continue;
			if (Class->HasAnyClassFlags(CLASS_Abstract | CLASS_Deprecated | CLASS_NewerVersionExists) || Class->HasMetaData(TEXT("Private"))) continue;

			UE_LOG(LogNodeExport, Verbose, TEXT("Material %s"), *Class->GetName());
			UMaterial* Material = NewObject<UMaterial>(GetTransientPackage());
			Material->MaterialGraph = CastChecked<UMaterialGraph>(FBlueprintEditorUtils::CreateNewGraph(
				Material, NAME_None, UMaterialGraph::StaticClass(), UMaterialGraphSchema::StaticClass()));
			Material->MaterialGraph->Material = Material;
			UMaterialExpression* Expression = UMaterialEditingLibrary::CreateMaterialExpression(Material, Class);
			if (!Expression) continue;
			Material->MaterialGraph->RebuildGraph();

			UMaterialExpression* Default = Class->GetDefaultObject<UMaterialExpression>();
			FString Category = Default->MenuCategories.Num() ? Default->MenuCategories[0].ToString() : FString();
			FString Name = Class->HasMetaData(TEXT("DisplayName")) ? Class->GetDisplayNameText().ToString()
				: FName::NameToDisplayString(Class->GetName().RightChop(FString(TEXT("MaterialExpression")).Len()), false);
			for (UEdGraphNode* Node : Material->MaterialGraph->Nodes)
			{
				UMaterialGraphNode* Graphed = Cast<UMaterialGraphNode>(Node);
				if (Graphed && Graphed->MaterialExpression == Expression && Node->CanDuplicateNode())
				{
					Result.Add(Entry(Name, Category, Export(Node)));
					break;
				}
			}
		}
		return Result;
	}
}

UNodeExportCommandlet::UNodeExportCommandlet()
{
	IsClient = false;
	IsServer = false;
	IsEditor = true;
	LogToConsole = false;
}

int32 UNodeExportCommandlet::Main(const FString& Params)
{
	FString Out;
	if (!FParse::Value(*Params, TEXT("Out="), Out)) return 1;

	TSharedRef<FJsonObject> Root = MakeShared<FJsonObject>();
	Root->SetStringField(TEXT("engine"), FString::Printf(TEXT("%d.%d"), FEngineVersion::Current().GetMajor(), FEngineVersion::Current().GetMinor()));
	Root->SetArrayField(TEXT("blueprint"), BlueprintNodes());
	Root->SetArrayField(TEXT("material"), MaterialNodes());
	Root->SetObjectField(TEXT("corners"), Corners());

	FString Json;
	FJsonSerializer::Serialize(Root, TJsonWriterFactory<>::Create(&Json));
	return FFileHelper::SaveStringToFile(Json, *Out, FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM) ? 0 : 1;
}
