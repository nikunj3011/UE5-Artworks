#pragma once

#include "CoreMinimal.h"
#include "AIController.h"
#include "BasicNPCController.generated.h"

UCLASS()
class ABCD_API ABasicNPCController : public AAIController
{
    GENERATED_BODY()

public:
    ABasicNPCController();

protected:
    virtual void BeginPlay() override;
    virtual void Tick(float DeltaTime) override;

    // The targeted interactable object class the NPC is looking for
    UPROPERTY(EditAnywhere, Category = "AI | Logic")
    TSubclassOf<AActor> SelectableObjectClass;

    // How close the NPC needs to get to the player before stopping
    UPROPERTY(EditAnywhere, Category = "AI | Logic")
    float AcceptanceRadius = 100.f;

private:
    bool bHasInteractedWithObject = false;

    UPROPERTY()
    AActor* TargetSelectableObject = nullptr;

    UPROPERTY()
    class APawn* PlayerCharacter = nullptr;

    void LookForSelectableObject();
    void MoveToPlayerWithPathfinding();
};