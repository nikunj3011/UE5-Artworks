#include "FlickeringLight.h"
#include "Components/PointLightComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Materials/MaterialInstanceDynamic.h"

AFlickeringLight::AFlickeringLight()
{
    PrimaryActorTick.bCanEverTick = true;

    // 1. Initialize structural components
    LightMesh = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("LightMesh"));
    RootComponent = LightMesh;

    PointLight = CreateDefaultSubobject<UPointLightComponent>(TEXT("PointLight"));
    PointLight->SetupAttachment(RootComponent);

    // 2. Set default color spectrum backup parameters if left blank
    ColorRange.Add(FLinearColor::Red);
    ColorRange.Add(FLinearColor::Blue);
    ColorRange.Add(FLinearColor::Green);

    TimeTracker = FMath::RandRange(0.f, 1000.f);
}

void AFlickeringLight::BeginPlay()
{
    Super::BeginPlay();

    // 3. Create a Dynamic Material Instance from Slot 0 of our Static Mesh
    if (LightMesh)
    {
        UMaterialInterface* BaseMaterial = LightMesh->GetMaterial(0);
        if (BaseMaterial)
        {
            DynamicMaterial = LightMesh->CreateDynamicMaterialInstance(0, BaseMaterial);
        }
    }
}

void AFlickeringLight::Tick(float DeltaTime)
{
    Super::Tick(DeltaTime);
    UpdateFlickerAndColor(DeltaTime);
}

void AFlickeringLight::UpdateFlickerAndColor(float DeltaTime)
{
    // --- PART 1: ORGANIC LIGHT FLICKER ---
    TimeTracker += DeltaTime * FlickerSpeedMultiplier;

    // Perlin Noise provides a smoother, more "natural" flame/spark flicker than completely raw random floats
    float NoiseSample = FMath::PerlinNoise1D(TimeTracker);
    
    // Normalize the noise from (-1 to 1) layout into standard alpha range (0 to 1)
    float NormalizedAlpha = (NoiseSample + 1.0f) * 0.5f;

    // Map alpha to our intensity limits
    float TargetIntensity = FMath::Lerp(MinIntensity, MaxIntensity, NormalizedAlpha);
    PointLight->SetIntensity(TargetIntensity);


    // --- PART 2: COLOR RANGE LOOPING ---
    if (ColorRange.Num() < 2) return;

    ColorTargetAlpha += DeltaTime * ColorTransitionSpeed;

    if (ColorTargetAlpha >= 1.0f)
    {
        // Advance indices once a color blend completes
        ColorTargetAlpha = 0.0f;
        CurrentColorIndex = NextColorIndex;
        NextColorIndex = (NextColorIndex + 1) % ColorRange.Num();
    }

    // Blend between the current indexed color and the upcoming target choice
    FLinearColor BlendedColor = FMath::Lerp(ColorRange[CurrentColorIndex], ColorRange[NextColorIndex], ColorTargetAlpha);

    // Update both the physical light component and the dynamic material shader parameter simultaneously
    PointLight->SetLightColor(BlendedColor);

    if (DynamicMaterial)
    {
        // Multiply the color by our alpha-based intensity multiplier so the mesh glows brightly when the light spikes!
        FLinearColor FinalMaterialGlow = BlendedColor * (TargetIntensity / MaxIntensity);
        DynamicMaterial->SetVectorParameterValue(MaterialColorParameterName, FinalMaterialGlow);
    }
}