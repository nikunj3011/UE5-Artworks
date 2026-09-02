#include "DialogueComponent.h"

FDialogueRow* UDialogueComponent::GetNode(FName NodeName)
{
    if (!DialogueTable) return nullptr;
    return DialogueTable->FindRow<FDialogueRow>(NodeName, TEXT(""));
}

void UDialogueComponent::StartDialogue(FName StartNode)
{
    CurrentNode = StartNode;
    FDialogueRow* Row = GetNode(CurrentNode);
    if (Row)
        OnDialogueNodeChanged.Broadcast(*Row);
}

void UDialogueComponent::ChooseOption(int32 Index)
{
    FDialogueRow* Row = GetNode(CurrentNode);
    if (!Row) return;

    if (Row->Choices.IsValidIndex(Index))
    {
        CurrentNode = Row->Choices[Index].NextNode;
    }
    else
    {
        CurrentNode = Row->NextNode;
    }

    FDialogueRow* NextRow = GetNode(CurrentNode);
    if (NextRow)
        OnDialogueNodeChanged.Broadcast(*NextRow);
}
