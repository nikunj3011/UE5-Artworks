#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "FlickeringLight.generated.h"

UCLASS()
class ABCD_API AFlickeringLight : public AActor
{
    GENERATED_BODY()

public:
    AFlickeringLight();

protected:
    virtual void BeginPlay() override;
    virtual void Tick(float DeltaTime) override;

    // --- Components ---
    UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Components")
    class UStaticMeshComponent* LightMesh;

    UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Components")
    class UPointLightComponent* PointLight;

    // --- Flicker Intensity Configuration ---
    UPROPERTY(EditAnywhere, Category = "Flicker | Intensity")
    float MinIntensity = 500.f;

    UPROPERTY(EditAnywhere, Category = "Flicker | Intensity")
    float MaxIntensity = 5000.f;

    // Adjusts how rapidly the flickering happens (Higher = more frantic)
    UPROPERTY(EditAnywhere, Category = "Flicker | Speed")
    float FlickerSpeedMultiplier = 15.f;

    // --- Color Shift Configuration ---
    // Populate this in the Editor with the colors you want to cycle between!
    UPROPERTY(EditAnywhere, Category = "Flicker | Color")
    TArray<FLinearColor> ColorRange;

    // How long it takes to blend smoothly from one color to the next
    UPROPERTY(EditAnywhere, Category = "Flicker | Color")
    float ColorTransitionSpeed = 2.0f;

    // Name of the Emissive/Color parameter inside your Material Graph
    UPROPERTY(EditAnywhere, Category = "Flicker | Color")
    FName MaterialColorParameterName = FName("EmissiveColor");

private:
    // Tracks runtime Perlin Noise calculations
    float TimeTracker;

    // Material controls
    UPROPERTY()
    class UMaterialInstanceDynamic* DynamicMaterial;

    int32 CurrentColorIndex = 0;
    int32 NextColorIndex = 1;
    float ColorTargetAlpha = 0.0f;

    void UpdateFlickerAndColor(float DeltaTime);
};