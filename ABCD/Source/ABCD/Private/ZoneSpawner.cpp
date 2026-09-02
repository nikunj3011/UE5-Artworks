#include "ZoneSpawner.h"
#include "Components/BoxComponent.h"
#include "Kismet/KismetMathLibrary.h"

AZoneSpawner::AZoneSpawner()
{
    SpawnBounds = CreateDefaultSubobject<UBoxComponent>(TEXT("SpawnBounds"));
    RootComponent = SpawnBounds;
}

void AZoneSpawner::BeginPlay()
{
    Super::BeginPlay();

    if (ObjectToSpawn)
    {
        for (int32 i = 0; i < TotalSpawnCount; i++)
        {
            SpawnRandomObject();
        }
    }
}

void AZoneSpawner::SpawnRandomObject()
{
    // Gather a random calculation point bound inside our localized box dimensions
    FVector RandomLocation = UKismetMathLibrary::RandomPointInBoundingBox(GetActorLocation(), SpawnBounds->GetScaledBoxExtent());
    FRotator RandomRotation = FRotator(FMath::RandRange(0.f, 360.f), FMath::RandRange(0.f, 360.f), FMath::RandRange(0.f, 360.f));

    FActorSpawnParameters SpawnParams;
    SpawnParams.SpawnCollisionHandlingOverride = ESpawnActorCollisionHandlingMethod::AdjustIfPossibleButAlwaysSpawn;

    AActor* SpawnedObj = GetWorld()->SpawnActor<AActor>(ObjectToSpawn, RandomLocation, RandomRotation, SpawnParams);

    if (SpawnedObj)
    {
        UPrimitiveComponent* RootPrimitive = Cast<UPrimitiveComponent>(SpawnedObj->GetRootComponent());
        if (RootPrimitive)
        {
            // Give it a tiny, asymmetrical push vector so objects drift right away
            FVector RandomImpulse = FVector(FMath::RandRange(-40.f, 40.f), FMath::RandRange(-40.f, 40.f), FMath::RandRange(10.f, 40.f));
            RootPrimitive->AddImpulse(RandomImpulse, NAME_None, true);
        }
    }
}