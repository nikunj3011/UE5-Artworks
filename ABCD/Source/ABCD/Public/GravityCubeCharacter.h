#pragma once

#include "../MyPlayerCharacter.h"
#include "GravityCubeCharacter.generated.h"

class AGravityAnchor;

UCLASS()
class ABCD_API AGravityCubeCharacter : public AMyPlayerCharacter
{
    GENERATED_BODY()

public:
    AGravityCubeCharacter();

    const TArray<TWeakObjectPtr<AGravityAnchor>>& GetAnchors() const { return Anchors; }
    int32 GetSelectedAnchorIndex() const { return SelectedAnchorIndex; }
    int32 GetDashCharges() const { return DashCharges; }
    bool IsAnchorMapOpen() const { return bMapOpen; }
    const FString& GetTeleportStatus() const { return TeleportStatus; }
    const AGravityAnchor* FindNearbyGravityAnchor() const;

protected:
    virtual void BeginPlay() override;
    virtual void Tick(float DeltaSeconds) override;
    virtual void SetupPlayerInputComponent(UInputComponent* Input) override;
    virtual void Move(const FInputActionValue& Value) override;
    virtual void Look(const FInputActionValue& Value) override;
    virtual void Jump() override;
    virtual void StopJumping() override;
    virtual void OnJumped_Implementation() override;
    virtual void Landed(const FHitResult& Hit) override;

    UPROPERTY(EditDefaultsOnly, Category = "Gravity Prototype|Input")
    TObjectPtr<UInputAction> TeleportAction;

    UPROPERTY(EditDefaultsOnly, Category = "Gravity Prototype|Input")
    TObjectPtr<UInputAction> SelectAnchorAction;

    UPROPERTY(EditDefaultsOnly, Category = "Gravity Prototype|Input")
    TObjectPtr<UInputAction> MapAction;

    UPROPERTY(EditDefaultsOnly, Category = "Gravity Prototype|Input")
    TObjectPtr<UInputAction> DashAction;

    UPROPERTY(EditDefaultsOnly, Category = "Gravity Prototype", meta = (ClampMin = "0.01"))
    float CameraRollSeconds = 0.55f;

    UPROPERTY(EditDefaultsOnly, Category = "Gravity Prototype", meta = (ClampMin = "0.0"))
    float FloatHoldSeconds = 0.25f;

    UPROPERTY(EditDefaultsOnly, Category = "Gravity Prototype", meta = (ClampMin = "0.01", ClampMax = "5.0"))
    float FloatFadeSeconds = 0.75f;

    UPROPERTY(EditDefaultsOnly, Category = "Gravity Prototype", meta = (ClampMin = "0.0"))
    float FloatDescentSpeed = 55.f;

    UPROPERTY(EditDefaultsOnly, Category = "Gravity Prototype", meta = (ClampMin = "0.0"))
    float DashSpeed = 1650.f;

    UPROPERTY(EditDefaultsOnly, Category = "Gravity Prototype", meta = (ClampMin = "0.0"))
    float LocalGravityRange = 200.f;

private:
    void TeleportToSelectedAnchor();
    void SwitchGravityOrSelectAnchor();
    bool ChangeGravityAtAnchor(const AGravityAnchor& Anchor, bool bTeleport);
    void ToggleAnchorMap();
    void Dash();
    void UpdateCamera();
    void UpdateFloat(float DeltaSeconds);
    void StopFloating();

    TArray<TWeakObjectPtr<AGravityAnchor>> Anchors;
    int32 SelectedAnchorIndex = 0;
    FString TeleportStatus;
    bool bMapOpen = false;

    FVector SurfaceUp = FVector::UpVector;
    FQuat CameraStartFrame = FQuat::Identity;
    FQuat CameraTargetFrame = FQuat::Identity;
    FQuat CameraFrame = FQuat::Identity;
    float CameraBlendSeconds = 0.f;
    double CameraYaw = 0.0;
    double CameraPitch = 0.0;

    bool bJumpHeld = false;
    bool bFloatArmed = false;
    bool bFloating = false;
    float SecondJumpHold = 0.f;
    float FloatElapsedSeconds = 0.f;
    float SavedGravityScale = 1.f;
    float SavedAirControl = 0.f;
    float SavedFallingFriction = 0.f;
    int32 DashCharges = 2;
    double LastDashTime = -10.0;
};
