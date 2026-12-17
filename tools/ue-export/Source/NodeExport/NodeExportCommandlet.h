#pragma once

#include "Commandlets/Commandlet.h"
#include "NodeExportCommandlet.generated.h"

/** Writes the engine's Blueprint and material nodes as clipboard text: -run=NodeExport -Out=<file.json> */
UCLASS()
class UNodeExportCommandlet : public UCommandlet
{
	GENERATED_BODY()

public:
	UNodeExportCommandlet();
	virtual int32 Main(const FString& Params) override;
};
