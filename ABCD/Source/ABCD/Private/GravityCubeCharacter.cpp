#include "GravityCubeCharacter.h"

#include "Components/CapsuleComponent.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "EnhancedInputComponent.h"
#include "GameFramework/CharacterMovementComponent.h"
#include "GameFramework/SpringArmComponent.h"
#include "GravityAnchor.h"
#include "InputActionValue.h"

AGravityCubeCharacter::AGravityCubeCharacter()
{
    PrimaryActorTick.bCanEverTick = true;
    JumpMaxCount = 2;
    CameraBoom->bUsePawnControlRotation = false;
    CameraBoom->SetAbsolute(false, true, false);
}

void AGravityCubeCharacter::BeginPlay()
{
    Super::BeginPlay();

    CameraBoom->bUsePawnControlRotation = false;
    CameraBoom->SetAbsolute(false, true, false);
    CameraFrame = FQuat(FRotator(0.0, GetActorRotation().Yaw, 0.0));
    CameraStartFrame = CameraTargetFrame = CameraFrame;
    CameraPitch = -15.0;
    UpdateCamera();

    for (TActorIterator<AGravityAnchor> It(GetWorld()); It; ++It)
    {
        Anchors.Add(*It);
    }
    Anchors.StableSort([](const auto& A, const auto& B)
    {
        return A->MapOrder == B->MapOrder ? A->MapLabel < B->MapLabel : A->MapOrder < B->MapOrder;
    });
}

void AGravityCubeCharacter::SetupPlayerInputComponent(UInputComponent* Input)
{
    Super::SetupPlayerInputComponent(Input);
    if (UEnhancedInputComponent* Enhanced = Cast<UEnhancedInputComponent>(Input))
    {
        if (TeleportAction)
        {
            Enhanced->BindAction(TeleportAction, ETriggerEvent::Started, this, &AGravityCubeCharacter::TeleportToSelectedAnchor);
        }
        if (SelectAnchorAction)
        {
            Enhanced->BindAction(SelectAnchorAction, ETriggerEvent::Started, this, &AGravityCubeCharacter::SelectNextAnchor);
        }
        if (MapAction)
        {
            Enhanced->BindAction(MapAction, ETriggerEvent::Started, this, &AGravityCubeCharacter::ToggleAnchorMap);
        }
        if (DashAction)
        {
            Enhanced->BindAction(DashAction, ETriggerEvent::Started, this, &AGravityCubeCharacter::Dash);
        }
    }
}

void AGravityCubeCharacter::Tick(float DeltaSeconds)
{
    Super::Tick(DeltaSeconds);

    CameraBlendSeconds += DeltaSeconds;
    const float Alpha = FMath::Clamp(CameraBlendSeconds / FMath::Max(CameraRollSeconds, 0.01f), 0.f, 1.f);
    CameraFrame = FQuat::Slerp(CameraStartFrame, CameraTargetFrame, FMath::SmoothStep(0.f, 1.f, Alpha));
    UpdateCamera();
    UpdateFloat(DeltaSeconds);

    if (GetCharacterMovement()->IsMovingOnGround() && GetWorld()->GetTimeSeconds() - LastDashTime >= 0.65)
    {
        DashCharges = 2;
    }
}

void AGravityCubeCharacter::UpdateCamera()
{
    const FQuat LocalView = FRotator(CameraPitch, CameraYaw, 0.0).Quaternion();
    CameraBoom->SetWorldRotation(CameraFrame * LocalView);
}

void AGravityCubeCharacter::Look(const FInputActionValue& Value)
{
    const FVector2D LookInput = Value.Get<FVector2D>();
    CameraYaw = FRotator::NormalizeAxis(CameraYaw + LookInput.X);
    CameraPitch = FMath::Clamp(CameraPitch + LookInput.Y, -75.0, 75.0);
    UpdateCamera();
}

void AGravityCubeCharacter::Move(const FInputActionValue& Value)
{
    const FVector2D Input = Value.Get<FVector2D>();
    const FVector Heading = CameraTargetFrame.RotateVector(FRotator(0.0, CameraYaw, 0.0).Vector());
    const FVector Right = FVector::CrossProduct(SurfaceUp, Heading);
    AddMovementInput(Heading, Input.Y);
    AddMovementInput(Right, Input.X);
}

void AGravityCubeCharacter::SelectNextAnchor()
{
    for (int32 Index = 0; Index < Anchors.Num(); ++Index)
    {
        SelectedAnchorIndex = (SelectedAnchorIndex + 1) % Anchors.Num();
        if (Anchors[SelectedAnchorIndex].IsValid())
        {
            break;
        }
    }
    TeleportStatus.Reset();
}

void AGravityCubeCharacter::ToggleAnchorMap()
{
    bMapOpen = !bMapOpen;
}

void AGravityCubeCharacter::TeleportToSelectedAnchor()
{
    const AGravityAnchor* Anchor = Anchors.IsValidIndex(SelectedAnchorIndex)
        ? Anchors[SelectedAnchorIndex].Get() : nullptr;
    if (!Anchor)
    {
        TeleportStatus = TEXT("No teleport destination");
        return;
    }

    const FVector NewUp = Anchor->GetActorUpVector();
    const FVector PreviousForward = CameraTargetFrame.GetForwardVector();
    const FVector LookHeading = CameraTargetFrame.RotateVector(FRotator(0.0, CameraYaw, 0.0).Vector());
    const FQuat Turn = FVector::DotProduct(SurfaceUp, NewUp) < -0.9999
        ? FQuat(LookHeading, PI) : FQuat::FindBetweenNormals(SurfaceUp, NewUp);
    const FQuat NewFrame = FRotationMatrix::MakeFromZX(NewUp, Turn.RotateVector(PreviousForward)).ToQuat();
    const FQuat NewBodyRotation = FRotationMatrix::MakeFromZX(NewUp, Turn.RotateVector(GetActorForwardVector())).ToQuat();

    const UCapsuleComponent* Capsule = GetCapsuleComponent();
    const FVector Destination = Anchor->GetActorLocation() + NewUp * (Capsule->GetScaledCapsuleHalfHeight() + 4.0);
    const FCollisionQueryParams Query(SCENE_QUERY_STAT(GravityAnchorLanding), false, this);
    const FCollisionResponseParams Responses(Capsule->GetCollisionResponseToChannels());
    if (GetWorld()->OverlapBlockingTestByChannel(Destination, NewBodyRotation,
        Capsule->GetCollisionObjectType(), Capsule->GetCollisionShape(), Query, Responses) ||
        !TeleportTo(Destination, NewBodyRotation.Rotator(), false, true))
    {
        TeleportStatus = TEXT("Destination blocked");
        return;
    }

    StopJumping();
    UCharacterMovementComponent* Movement = GetCharacterMovement();
    Movement->StopMovementImmediately();
    ConsumeMovementInputVector();
    SurfaceUp = NewUp;
    Movement->SetGravityDirection(-SurfaceUp);
    Movement->SetMovementMode(MOVE_Falling);

    CameraStartFrame = CameraFrame;
    CameraTargetFrame = NewFrame;
    CameraBlendSeconds = 0.f;
    UpdateCamera();
    TeleportStatus.Reset();
}

void AGravityCubeCharacter::Jump()
{
    bJumpHeld = true;
    Super::Jump();
}

void AGravityCubeCharacter::StopJumping()
{
    bJumpHeld = false;
    bFloatArmed = false;
    SecondJumpHold = 0.f;
    StopFloating();
    Super::StopJumping();
}

void AGravityCubeCharacter::OnJumped_Implementation()
{
    Super::OnJumped_Implementation();
    bFloatArmed = JumpCurrentCount >= 2 && JumpCurrentCountPreJump == 1;
}

void AGravityCubeCharacter::UpdateFloat(float DeltaSeconds)
{
    UCharacterMovementComponent* Movement = GetCharacterMovement();
    if (!Movement->IsFalling())
    {
        StopFloating();
        return;
    }
    if (!bJumpHeld || !bFloatArmed || bFloating)
    {
        return;
    }

    SecondJumpHold += DeltaSeconds;
    if (SecondJumpHold >= FloatHoldSeconds)
    {
        SavedGravityScale = Movement->GravityScale;
        SavedAirControl = Movement->AirControl;
        SavedFallingFriction = Movement->FallingLateralFriction;
        Movement->GravityScale = 0.f;
        Movement->AirControl = 1.f;
        Movement->FallingLateralFriction = 2.f;
        Movement->Velocity = FVector::VectorPlaneProject(Movement->Velocity, SurfaceUp);
        bFloating = true;
    }
}

void AGravityCubeCharacter::StopFloating()
{
    if (bFloating)
    {
        UCharacterMovementComponent* Movement = GetCharacterMovement();
        Movement->GravityScale = SavedGravityScale;
        Movement->AirControl = SavedAirControl;
        Movement->FallingLateralFriction = SavedFallingFriction;
        bFloating = false;
    }
}

void AGravityCubeCharacter::Landed(const FHitResult& Hit)
{
    StopJumping();
    Super::Landed(Hit);
}

void AGravityCubeCharacter::Dash()
{
    UCharacterMovementComponent* Movement = GetCharacterMovement();
    const double Now = GetWorld()->GetTimeSeconds();
    if (DashCharges == 0 || Now - LastDashTime < 0.1 ||
        (!Movement->IsMovingOnGround() && !Movement->IsFalling()))
    {
        return;
    }

    FVector Direction = FVector::VectorPlaneProject(GetPendingMovementInputVector(), SurfaceUp).GetSafeNormal();
    if (Direction.IsNearlyZero())
    {
        Direction = FVector::VectorPlaneProject(GetLastMovementInputVector(), SurfaceUp).GetSafeNormal();
    }
    if (Direction.IsNearlyZero())
    {
        Direction = CameraTargetFrame.RotateVector(FRotator(0.0, CameraYaw, 0.0).Vector());
    }

    Movement->Velocity = Direction * DashSpeed + Movement->Velocity.ProjectOnToNormal(SurfaceUp);
    --DashCharges;
    LastDashTime = Now;
}
