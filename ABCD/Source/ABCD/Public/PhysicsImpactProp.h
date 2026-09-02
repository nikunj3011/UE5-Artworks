#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "PhysicsImpactProp.generated.h"

UCLASS()
class ABCD_API APhysicsImpactProp : public AActor
{
    GENERATED_BODY()

public:
    APhysicsImpactProp();

protected:
    virtual void BeginPlay() override;

    UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Components")
    class UStaticMeshComponent* MeshComp;

    // The .wav / Sound Cue asset played upon physical collision
    UPROPERTY(EditAnywhere, Category = "Audio Feedback")
    class USoundBase* ThudSound;

    // Multiplier converting vector movement velocity directly to decibel scaling
    UPROPERTY(EditAnywhere, Category = "Audio Feedback")
    float SoundVolumeMultiplier = 0.002f;

    // Cutoff speed to ignore resting micro-vibrations on the floor
    UPROPERTY(EditAnywhere, Category = "Audio Feedback")
    float MinImpactThreshold = 50.f;

    UFUNCTION()
    void OnPhysicsHit(UPrimitiveComponent* HitComp, AActor* OtherActor, UPrimitiveComponent* OtherComp, FVector NormalImpulse, const FHitResult& Hit);
};