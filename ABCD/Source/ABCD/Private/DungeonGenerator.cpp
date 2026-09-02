// Fill out your copyright notice in the Description page of Project Settings.


#include "DungeonGenerator.h"

ADungeonGenerator::ADungeonGenerator()
{
    PrimaryActorTick.bCanEverTick = false;
}

void ADungeonGenerator::BeginPlay()
{
    Super::BeginPlay();
    GenerateDungeon();
}

void ADungeonGenerator::GenerateDungeon()
{
    for (int32 x = 0; x < GridSize; x++)
    {
        for (int32 y = 0; y < GridSize; y++)
        {
            // Calculate world position
            FVector SpawnPos = GetActorLocation() + FVector(x * TileSize, y * TileSize, 0.0f);
            float RandVal = FMath::FRand(); // Random float between 0 and 1

            // 1. Edge Walls (Creates a border)
            if (x == 0 || y == 0 || x == GridSize - 1 || y == GridSize - 1)
            {
                GetWorld()->SpawnActor<AActor>(WallClass, SpawnPos, FRotator::ZeroRotator);
            }
            // 2. Random Internal Walls
            else if (RandVal < WallProbability)
            {
                GetWorld()->SpawnActor<AActor>(WallClass, SpawnPos, FRotator::ZeroRotator);
            }
            // 3. Random Enemies (Only if no wall was spawned)
            else if (RandVal < WallProbability + EnemyProbability)
            {
                GetWorld()->SpawnActor<AActor>(EnemyClass, SpawnPos, FRotator::ZeroRotator);
            }
            // 4. Random Pickups
            else if (FMath::FRand() < 0.02f)
            {
                GetWorld()->SpawnActor<AActor>(PickupClass, SpawnPos, FRotator::ZeroRotator);
            }
        }
    }
}

void ADungeonGenerator::Tick(float DeltaTime)
{
    Super::Tick(DeltaTime);
}

