#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "ProximityGlowActor.generated.h"

UCLASS()
class ABCD_API AProximityGlowActor : public AActor
{
    GENERATED_BODY()

public:
    AProximityGlowActor();

protected:
    virtual void BeginPlay() override;
    virtual void Tick(float DeltaTime) override;

    UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Components")
    class UStaticMeshComponent* MeshComp;

    // The maximum range (in centimeters) where the object begins reacting
    UPROPERTY(EditAnywhere, Category = "Glow Settings")
    float GlowRadius = 600.f;

    // How intense the glow shader gets when standing directly on top of the object
    UPROPERTY(EditAnywhere, Category = "Glow Settings")
    float MaxGlowIntensity = 15.f;

    // Name of your Scalar parameter inside the Material graph
    UPROPERTY(EditAnywhere, Category = "Glow Settings")
    FName GlowParamName = FName("ProximityGlow");

private:
    UPROPERTY()
    class UMaterialInstanceDynamic* DynamicMaterial;

    UPROPERTY()
    class APawn* PlayerPawn;
};