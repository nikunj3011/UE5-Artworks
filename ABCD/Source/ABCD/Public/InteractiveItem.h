// Fill out your copyright notice in the Description page of Project Settings.

#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "InteractableInterface.h"
#include "InteractiveItem.generated.h"

UCLASS()
class ABCD_API AInteractiveItem : public AActor, public IInteractableInterface
{
    GENERATED_BODY()

public:
    AInteractiveItem();

    // Interface implementation overrides
    virtual void Interact(class AMyPlayerCharacter* InstigatorCharacter) override;
    virtual FString GetInteractPrompt() override { return PromptMessage; }

protected:
    UPROPERTY(VisibleAnywhere)
    class UStaticMeshComponent* MeshComp;

    UPROPERTY(EditAnywhere, Category = "Interaction")
    FString PromptMessage = "Collect Item";
};