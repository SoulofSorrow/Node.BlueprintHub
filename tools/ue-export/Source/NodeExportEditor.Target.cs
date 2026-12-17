using UnrealBuildTool;

public class NodeExportEditorTarget : TargetRules
{
	public NodeExportEditorTarget(TargetInfo Target) : base(Target)
	{
		Type = TargetType.Editor;
		DefaultBuildSettings = BuildSettingsVersion.Latest;
		IncludeOrderVersion = EngineIncludeOrderVersion.Latest;
		ExtraModuleNames.Add("NodeExport");
	}
}
