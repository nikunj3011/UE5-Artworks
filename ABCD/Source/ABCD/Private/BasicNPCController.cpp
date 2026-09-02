#include "BasicNPCController.h"
#include "Kismet/GameplayStatics.h"
#include "Navigation/PathFollowingComponent.h"

ABasicNPCController::ABasicNPCController()
{
    PrimaryActorTick.bCanEverTick = true;
}

void ABasicNPCController::BeginPlay()
{
    Super::BeginPlay();

    // 1. Locate and cache our player reference
    PlayerCharacter = UGameplayStatics::GetPlayerPawn(GetWorld(), 0);

    // 2. Scan the map for our target item
    LookForSelectableObject();
}

void ABasicNPCController::Tick(float DeltaTime)
{
    Super::Tick(DeltaTime);

    if (!bHasInteractedWithObject && TargetSelectableObject)
    {
        // Simple condition: Check if NPC has physically arrived at the object location
        float DistanceToObject = FVector::Dist(GetPawn()->GetActorLocation(), TargetSelectableObject->GetActorLocation());

        if (DistanceToObject <= AcceptanceRadius + 50.f)
        {
            bHasInteractedWithObject = true;

            // Optional: Destroy or change the target object state here
            TargetSelectableObject->Destroy();
        }
        else
        {
            // Pathfind toward the selectable object first
            MoveToActor(TargetSelectableObject, AcceptanceRadius);
        }
    }
    else if (bHasInteractedWithObject && PlayerCharacter)
    {
        // Object goal reached! Now track and chase the main character with pathfinding
        MoveToPlayerWithPathfinding();
    }
}

void ABasicNPCController::LookForSelectableObject()
{
    if (SelectableObjectClass)
    {
        // Finds the closest instance of our target object placed in the world
        TargetSelectableObject = UGameplayStatics::GetActorOfClass(GetWorld(), SelectableObjectClass);
    }
}

void ABasicNPCController::MoveToPlayerWithPathfinding()
{
    // Unreal's built-in pathfinding logic node
    // Uses the NavMesh to calculate routes around level obstacles automatically
    EPathFollowingRequestResult::Type MoveResult =
        MoveToActor(
            PlayerCharacter,
            AcceptanceRadius,
            true,
            true,
            true,
            nullptr,
            true
        );
}