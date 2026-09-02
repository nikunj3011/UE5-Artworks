#include "BasicNPCCharacte.h"
#include "BasicNPCController.h"
#include "GameFramework/CharacterMovementComponent.h"

ABasicNPCCharacte::ABasicNPCCharacte()
{
    PrimaryActorTick.bCanEverTick = false;

    // 1. Force this character body to use our newly customized AI Brain Controller class
    AIControllerClass = ABasicNPCController::StaticClass();
    AutoPossessAI = EAutoPossessAI::PlacedInWorldOrSpawned;

    // 2. Adjust default pacing settings so path movement looks natural
    GetCharacterMovement()->MaxWalkSpeed = 400.f;
    GetCharacterMovement()->bOrientRotationToMovement = true; // Rotate body toward movement path direction
}