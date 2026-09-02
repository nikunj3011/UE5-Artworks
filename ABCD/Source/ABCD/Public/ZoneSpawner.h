#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "ZoneSpawner.generated.h"

UCLASS()
class ABCD_API AZoneSpawner : public AActor
{
    GENERATED_BODY()

public:
    AZoneSpawner();

protected:
    virtual void BeginPlay() override;

    UPROPERTY(VisibleAnywhere)
    class UBoxComponent* SpawnBounds;

    // Assign your custom APhysicsImpactProp class asset here
    UPROPERTY(EditAnywhere, Category = "Spawner Configuration")
    TSubclassOf<AActor> ObjectToSpawn;

    UPROPERTY(EditAnywhere, Category = "Spawner Configuration")
    int32 TotalSpawnCount = 15;

    void SpawnRandomObject();
};