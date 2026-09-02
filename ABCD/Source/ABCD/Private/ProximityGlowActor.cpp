#include "ProximityGlowActor.h"
#include "Components/StaticMeshComponent.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Kismet/GameplayStatics.h"

AProximityGlowActor::AProximityGlowActor()
{
    PrimaryActorTick.bCanEverTick = true;

    MeshComp = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("MeshComp"));
    RootComponent = MeshComp;
}

void AProximityGlowActor::BeginPlay()
{
    Super::BeginPlay();

    // Cache the player pawn so we aren't fetching it raw every single frame
    PlayerPawn = UGameplayStatics::GetPlayerPawn(GetWorld(), 0);

    if (MeshComp)
    {
        UMaterialInterface* BaseMaterial = MeshComp->GetMaterial(0);
        if (BaseMaterial)
        {
            DynamicMaterial = MeshComp->CreateDynamicMaterialInstance(0, BaseMaterial);
        }
    }
}

void AProximityGlowActor::Tick(float DeltaTime)
{
    Super::Tick(DeltaTime);

    if (!PlayerPawn || !DynamicMaterial) return;

    // 1. Calculate structural math distance between player and this actor
    float Distance = FVector::Dist(GetActorLocation(), PlayerPawn->GetActorLocation());

    // 2. Check if player is within the active radius
    if (Distance <= GlowRadius)
    {
        // Inverse linear mapping: Close distance = 1.0 Alpha, Far edge distance = 0.0 Alpha
        float GlowAlpha = 1.0f - (Distance / GlowRadius);
        float FinalGlowIntensity = GlowAlpha * MaxGlowIntensity;

        DynamicMaterial->SetScalarParameterValue(GlowParamName, FinalGlowIntensity);
    }
    else
    {
        // Player left the area completely, kill the emissive glow parameter
        DynamicMaterial->SetScalarParameterValue(GlowParamName, 0.0f);
    }
}