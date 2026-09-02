// Fill out your copyright notice in the Description page of Project Settings.

#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "DungeonGenerator.generated.h"

UCLASS()
class ABCD_API ADungeonGenerator : public AActor
{
	GENERATED_BODY()
	
public:	
	// Sets default values for this actor's properties
	ADungeonGenerator();

protected:
    virtual void BeginPlay() override;

    // Configuration
    UPROPERTY(EditAnywhere, Category = "Dungeon")
    int32 GridSize = 20;

    UPROPERTY(EditAnywhere, Category = "Dungeon")
    float TileSize = 100.0f; // Size of your cube

    // Classes to Spawn
    UPROPERTY(EditAnywhere, Category = "Dungeon")
    TSubclassOf<AActor> WallClass;

    UPROPERTY(EditAnywhere, Category = "Dungeon")
    TSubclassOf<AActor> EnemyClass;

    UPROPERTY(EditAnywhere, Category = "Dungeon")
    TSubclassOf<AActor> PickupClass;

    // Randomization weights (0.0 to 1.0)
    UPROPERTY(EditAnywhere, Category = "Dungeon")
    float WallProbability = 0.3f;

    UPROPERTY(EditAnywhere, Category = "Dungeon")
    float EnemyProbability = 0.05f;

    void GenerateDungeon();

public:	
	// Called every frame
	virtual void Tick(float DeltaTime) override;

};
