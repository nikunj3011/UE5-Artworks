#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "GravityZone.generated.h"

UCLASS()
class ABCD_API AGravityZone : public AActor
{
    GENERATED_BODY()

public:
    AGravityZone();

protected:
    UPROPERTY(VisibleAnywhere)
    class UBoxComponent* ZoneCollider;

    // Controls floating movement friction inside space boundaries
    UPROPERTY(EditAnywhere, Category = "Space Physics")
    float FloatDamping = 3.0f;

    // Tracks historical damping parameters to accurately revert settings upon leaving
    TMap<UPrimitiveComponent*, float> TrackedPhysicsObjects;

    UFUNCTION()
    void OnZoneEnter(UPrimitiveComponent* OverlappedComp, AActor* OtherActor, UPrimitiveComponent* OtherComp, int32 OtherBodyIndex, bool bFromSweep, const FHitResult& SweepResult);

    UFUNCTION()
    void OnZoneLeave(UPrimitiveComponent* OverlappedComp, AActor* OtherActor, UPrimitiveComponent* OtherComp, int32 OtherBodyIndex);
};