#pragma once

#include "CoreMinimal.h"
#include "Components/ActorComponent.h"
#include "FDialogueRow.h"
#include "DialogueComponent.generated.h"

DECLARE_DYNAMIC_MULTICAST_DELEGATE_OneParam(FOnDialogueNodeChanged, const FDialogueRow&, Node);

UCLASS(ClassGroup = (Custom), meta = (BlueprintSpawnableComponent))
class ABCD_API UDialogueComponent : public UActorComponent
{
    GENERATED_BODY()

public:
    UPROPERTY(EditAnywhere, BlueprintReadWrite)
    UDataTable* DialogueTable;

    UPROPERTY(BlueprintAssignable)
    FOnDialogueNodeChanged OnDialogueNodeChanged;

    UFUNCTION(BlueprintCallable)
    void StartDialogue(FName StartNode);

    UFUNCTION(BlueprintCallable)
    void ChooseOption(int32 Index);

private:
    FName CurrentNode;
    FDialogueRow* GetNode(FName NodeName);
};
