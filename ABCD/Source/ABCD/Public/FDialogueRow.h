#pragma once

#include "CoreMinimal.h"
#include "Engine/DataTable.h"
#include "FDialogueRow.generated.h"

USTRUCT(BlueprintType)
struct FDialogueChoice
{
    GENERATED_BODY()

    UPROPERTY(EditAnywhere, BlueprintReadWrite)
    FName ChoiceText;

    UPROPERTY(EditAnywhere, BlueprintReadWrite)
    FName NextNode;
};

USTRUCT(BlueprintType)
struct FDialogueRow : public FTableRowBase
{
    GENERATED_BODY()

    UPROPERTY(EditAnywhere, BlueprintReadWrite)
    FName Speaker;

    UPROPERTY(EditAnywhere, BlueprintReadWrite, meta = (MultiLine = true))
    FString Text;

    UPROPERTY(EditAnywhere, BlueprintReadWrite)
    TArray<FDialogueChoice> Choices;

    UPROPERTY(EditAnywhere, BlueprintReadWrite)
    FName NextNode;
};
