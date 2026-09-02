#include "BlinkCharacter.h"
#include "EnhancedInputComponent.h"
#include "Components/CapsuleComponent.h"
#include "NiagaraFunctionLibrary.h"
#include "Engine/World.h"

ABlinkCharacter::ABlinkCharacter()
{
    PrimaryActorTick.bCanEverTick = false;
}

void ABlinkCharacter::SetupPlayerInputComponent(UInputComponent* PlayerInputComponent)
{
    Super::SetupPlayerInputComponent(PlayerInputComponent);

    // Bind our flash-teleport action to the Enhanced Input component matrix
    if (UEnhancedInputComponent* EnhancedInputComp = Cast<UEnhancedInputComponent>(PlayerInputComponent))
    {
        if (BlinkAction)
        {
            EnhancedInputComp->BindAction(BlinkAction, ETriggerEvent::Started, this, &ABlinkCharacter::ExecuteBlink);
        }
    }
}

void ABlinkCharacter::ExecuteBlink()
{
    FVector StartLocation = GetActorLocation();
    FVector ForwardVector = GetActorForwardVector();

    // Calculate the raw target destination line
    FVector TargetLocation = StartLocation + (ForwardVector * BlinkDistance);

    // Spawn starting location flash particle burst
    if (BlinkVFXAsset)
    {
        UNiagaraFunctionLibrary::SpawnSystemAtLocation(GetWorld(), BlinkVFXAsset, StartLocation);
    }

    // --- THE FLAWLESS SWEEP CHECK ---
    // Instead of a single laser line, we move our entire capsule body forward in a simulation check
    FHitResult SweepHit;
    FCollisionQueryParams QueryParams;
    QueryParams.AddIgnoredActor(this);

    FCollisionShape CharacterCapsule = GetCapsuleComponent()->GetCollisionShape();

    bool bHitObstacle = GetWorld()->SweepSingleByChannel(
        SweepHit,
        StartLocation,
        TargetLocation,
        GetActorQuat(),
        ECC_Visibility, // Checks against all visible walls and blocking geometry
        CharacterCapsule,
        QueryParams
    );

    if (bHitObstacle)
    {
        // If we hit a wall mid-teleport, snap our target destination directly to the collision impact point!
        TargetLocation = SweepHit.Location;
    }

    // --- EXECUTE TELEPORT ---
    TeleportTo(TargetLocation, GetActorRotation());

    // Spawn arrival location flash particle burst
    if (BlinkVFXAsset)
    {
        UNiagaraFunctionLibrary::SpawnSystemAtLocation(GetWorld(), BlinkVFXAsset, TargetLocation);
    }
}