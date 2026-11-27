#include "MyPlayerCharacter.h"
#include "GameFramework/SpringArmComponent.h"
#include "Camera/CameraComponent.h"
#include "GameFramework/CharacterMovementComponent.h"
#include "EnhancedInputComponent.h"
#include "EnhancedInputSubsystems.h"
#include "UInteractionWidget.h" 
#include "Components/TextBlock.h"
#include "Kismet/KismetMaterialLibrary.h"
#include "Materials/MaterialParameterCollection.h" 

// --- BLINK INCLUDES ---
#include "Components/CapsuleComponent.h"
#include "NiagaraFunctionLibrary.h"
#include "Engine/World.h"

// --- INTERACTION INCLUDES ---
#include "InteractableInterface.h"
#include "DrawDebugHelpers.h"

AMyPlayerCharacter::AMyPlayerCharacter()
{
    // 1. Setup the Camera Boom
    CameraBoom = CreateDefaultSubobject<USpringArmComponent>(TEXT("CameraBoom"));
    CameraBoom->SetupAttachment(RootComponent);
    CameraBoom->TargetArmLength = 400.0f;
    CameraBoom->bUsePawnControlRotation = true;

    // 2. Setup the Follow Camera
    FollowCamera = CreateDefaultSubobject<UCameraComponent>(TEXT("FollowCamera"));
    FollowCamera->SetupAttachment(CameraBoom, USpringArmComponent::SocketName);
    FollowCamera->bUsePawnControlRotation = false;

    // 3. Configure Character Movement
    GetCharacterMovement()->bOrientRotationToMovement = true;
    GetCharacterMovement()->RotationRate = FRotator(0.0f, 500.0f, 0.0f);
    GetCharacterMovement()->JumpZVelocity = 700.f;
    GetCharacterMovement()->AirControl = 0.35f;
}

void AMyPlayerCharacter::BeginPlay()
{
    Super::BeginPlay();

    // Add Input Mapping Context
    if (APlayerController* PlayerController = Cast<APlayerController>(Controller))
    {
        if (UEnhancedInputLocalPlayerSubsystem* Subsystem = ULocalPlayer::GetSubsystem<UEnhancedInputLocalPlayerSubsystem>(PlayerController->GetLocalPlayer()))
        {
            if (DefaultMappingContext)
            {
                Subsystem->AddMappingContext(DefaultMappingContext, 0);
            }
        }
    }
}

void AMyPlayerCharacter::SetupPlayerInputComponent(UInputComponent* PlayerInputComponent)
{
    Super::SetupPlayerInputComponent(PlayerInputComponent);

    // Bind actions
    if (UEnhancedInputComponent* EnhancedInputComponent = Cast<UEnhancedInputComponent>(PlayerInputComponent))
    {
        // Jumping
        if (JumpAction)
        {
            EnhancedInputComponent->BindAction(JumpAction, ETriggerEvent::Started, this, &ACharacter::Jump);
            EnhancedInputComponent->BindAction(JumpAction, ETriggerEvent::Completed, this, &ACharacter::StopJumping);
            EnhancedInputComponent->BindAction(JumpAction, ETriggerEvent::Canceled, this, &ACharacter::StopJumping);
        }

        // Moving
        if (MoveAction)
        {
            EnhancedInputComponent->BindAction(MoveAction, ETriggerEvent::Triggered, this, &AMyPlayerCharacter::Move);
        }

        // Looking
        if (LookAction)
        {
            EnhancedInputComponent->BindAction(LookAction, ETriggerEvent::Triggered, this, &AMyPlayerCharacter::Look);
        }

        // Blink Action
        if (BlinkAction)
        {
            EnhancedInputComponent->BindAction(BlinkAction, ETriggerEvent::Started, this, &AMyPlayerCharacter::ExecuteBlink);
        }

        // --- NEW: INTERACT ACTION BINDING ---
        if (InteractAction)
        {
            EnhancedInputComponent->BindAction(InteractAction, ETriggerEvent::Started, this, &AMyPlayerCharacter::OnInteractPressed);
        }
    }
}

void AMyPlayerCharacter::Move(const FInputActionValue& Value)
{
    FVector2D MovementVector = Value.Get<FVector2D>();

    if (Controller != nullptr)
    {
        const FRotator Rotation = Controller->GetControlRotation();
        const FRotator YawRotation(0, Rotation.Yaw, 0);

        const FVector ForwardDirection = FRotationMatrix(YawRotation).GetUnitAxis(EAxis::X);
        const FVector RightDirection = FRotationMatrix(YawRotation).GetUnitAxis(EAxis::Y);

        AddMovementInput(ForwardDirection, MovementVector.Y);
        AddMovementInput(RightDirection, MovementVector.X);
    }
}

void AMyPlayerCharacter::Look(const FInputActionValue& Value)
{
    FVector2D LookAxisVector = Value.Get<FVector2D>();

    if (Controller != nullptr)
    {
        AddControllerYawInput(LookAxisVector.X);
        AddControllerPitchInput(LookAxisVector.Y);
    }
}

void AMyPlayerCharacter::TakeDamage(float Amount)
{
    Health -= Amount;

    ShowInteractionUI(FString::Printf(TEXT("Health: %.0f%%"), Health * 100.f));

    if (Health <= 0.f)
    {
        ShowInteractionUI(TEXT("YOU DIED"));
    }
}

void AMyPlayerCharacter::ShowInteractionUI(FString Message)
{
    if (!InteractionWidgetClass) return;

    if (!InteractionWidgetInstance)
    {
        InteractionWidgetInstance = CreateWidget<UUInteractionWidget>(GetWorld(), InteractionWidgetClass);
    }

    if (InteractionWidgetInstance)
    {
        InteractionWidgetInstance->UpdateHealth(this->Health);

        if (Health >= 0)
        {
            InteractionWidgetInstance->SetWinStatus(true);
        }
        else
        {
            InteractionWidgetInstance->SetWinStatus(false);
        }

        if (!InteractionWidgetInstance->IsInViewport())
        {
            InteractionWidgetInstance->AddToViewport();
        }
    }
}

void AMyPlayerCharacter::Tick(float DeltaTime)
{
    Super::Tick(DeltaTime);

    // 1. Send player position vector to GPU for grass glowing
    FLinearColor PlayerColorVector = FLinearColor(GetActorLocation());
    if (GlobalMaterialParameterCollection)
    {
        UKismetMaterialLibrary::SetVectorParameterValue(
            GetWorld(),
            GlobalMaterialParameterCollection,
            FName("PlayerPosition"),
            PlayerColorVector
        );
    }

    // 2. --- NEW: Check what the player is looking at every frame ---
    CheckForInteractable();
}

// --- NEW FUNCTION: RAYCAST TO FIND INTERACTABLE OBJECTS ---
void AMyPlayerCharacter::CheckForInteractable()
{
    if (!FollowCamera) return;

    FVector StartLoc = FollowCamera->GetComponentLocation();
    FVector ForwardVec = FollowCamera->GetForwardVector();
    FVector EndLoc = StartLoc + (ForwardVec * InteractDistance);

    FHitResult HitResult;
    FCollisionQueryParams Params;
    Params.AddIgnoredActor(this);

    // Raycast out from camera forward axis
    bool bHit = GetWorld()->LineTraceSingleByChannel(HitResult, StartLoc, EndLoc, ECC_Visibility, Params);

    if (bHit && HitResult.GetActor())
    {
        // Check if the object implements our IInteractableInterface
        if (HitResult.GetActor()->GetClass()->ImplementsInterface(UInteractableInterface::StaticClass()))
        {
            CurrentInteractableActor = HitResult.GetActor();

            IInteractableInterface* Interactable = Cast<IInteractableInterface>(CurrentInteractableActor);
            FString PromptText = Interactable ? Interactable->GetInteractPrompt() : TEXT("Interact");

            // Display UI Widget Prompt
            ShowInteractionUI(FString::Printf(TEXT("[E] %s"), *PromptText));
            return;
        }
    }

    // Clear target and hide UI if looking away or out of range
    CurrentInteractableActor = nullptr;
    if (InteractionWidgetInstance && InteractionWidgetInstance->IsInViewport())
    {
        InteractionWidgetInstance->RemoveFromParent();
    }
}

// --- NEW FUNCTION: TRIGGER INTERACTION ON KEY PRESS ---
void AMyPlayerCharacter::OnInteractPressed()
{
    if (CurrentInteractableActor)
    {
        if (IInteractableInterface* Interactable = Cast<IInteractableInterface>(CurrentInteractableActor))
        {
            Interactable->Interact(this);
        }
    }
}

// --- SAFE BLINK TELEPORTATION ---
void AMyPlayerCharacter::ExecuteBlink()
{
    FVector StartLocation = GetActorLocation();
    FVector ForwardVector = GetActorForwardVector();
    FVector TargetLocation = StartLocation + (ForwardVector * BlinkDistance);

    if (BlinkVFXAsset)
    {
        UNiagaraFunctionLibrary::SpawnSystemAtLocation(GetWorld(), BlinkVFXAsset, StartLocation);
    }

    FHitResult SweepHit;
    FCollisionQueryParams QueryParams;
    QueryParams.AddIgnoredActor(this);

    FCollisionShape CharacterCapsule = GetCapsuleComponent()->GetCollisionShape();

    bool bHitObstacle = GetWorld()->SweepSingleByChannel(
        SweepHit,
        StartLocation,
        TargetLocation,
        GetActorQuat(),
        ECC_Visibility,
        CharacterCapsule,
        QueryParams
    );

    if (bHitObstacle)
    {
        TargetLocation = SweepHit.Location;
    }

    TeleportTo(TargetLocation, GetActorRotation());

    if (BlinkVFXAsset)
    {
        UNiagaraFunctionLibrary::SpawnSystemAtLocation(GetWorld(), BlinkVFXAsset, TargetLocation);
    }
}
