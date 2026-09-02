// Fill out your copyright notice in the Description page of Project Settings.

#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "JumpPad.generated.h"

UCLASS()
class ABCD_API AJumpPad : public AActor
{
	GENERATED_BODY()
	
public:	
	// Sets default values for this actor's properties
	AJumpPad();

protected:
	// Called when the game starts or when spawned

public:	
	// Called every frame
    // The visual mesh of the pad
    UPROPERTY(VisibleAnywhere)
    class UStaticMeshComponent* PadMesh;

    // The invisible trigger zone
    UPROPERTY(VisibleAnywhere)
    class UBoxComponent* TriggerBox;

    // How high to launch
    UPROPERTY(EditAnywhere, Category = "Jump Settings")
    float LaunchStrength = 1500.f;

    UFUNCTION()
    void OnPadOverlap(UPrimitiveComponent* OverlappedComp, AActor* OtherActor, UPrimitiveComponent* OtherComp, int32 OtherBodyIndex, bool bFromSweep, const FHitResult& SweepResult);

};
