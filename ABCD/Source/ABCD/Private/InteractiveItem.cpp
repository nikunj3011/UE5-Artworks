#include "InteractiveItem.h"
#include "./ABCD/MyPlayerCharacter.h"
#include "Components/StaticMeshComponent.h"

AInteractiveItem::AInteractiveItem()
{
    PrimaryActorTick.bCanEverTick = false;
    MeshComp = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("MeshComp"));
    RootComponent = MeshComp;
}

void AInteractiveItem::Interact(AMyPlayerCharacter* InstigatorCharacter)
{
    // DO SOMETHING AFTERWARDS: Heal player, grant score, play sound, or destroy object!
    if (InstigatorCharacter)
    {
        // Example: Heal the player when picked up
        InstigatorCharacter->TakeDamage(-0.25f); // Negative damage adds health
    }

    // Destroy item after collection
    Destroy();
}