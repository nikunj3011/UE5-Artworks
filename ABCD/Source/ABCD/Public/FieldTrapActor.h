// Fill out your copyright notice in the Description page of Project Settings.

#pragma once

#include "CoreMinimal.h"
#include "Components/SphereComponent.h"
#include "GameFramework/Actor.h"
#include "FieldTrapActor.generated.h"

UCLASS()
class ABCD_API AFieldTrapActor : public AActor
{
	GENERATED_BODY()
	
public:	
	// Sets default values for this actor's properties
	AFieldTrapActor();

protected:
	virtual void BeginPlay() override;

	// The Trigger Volume
	UPROPERTY(VisibleAnywhere, Category = "Components")
	USphereComponent* TrapZone;

	// Configuration
	UPROPERTY(EditAnywhere, Category = "Trap Settings")
	float SlowModifier = 0.2f; // 20% of original speed

	UPROPERTY(EditAnywhere, Category = "Trap Settings")
	float LaunchDelay = 3.0f;

	UPROPERTY(EditAnywhere, Category = "Trap Settings")
	float LaunchForce = 2000.0f;

	// Functions to handle overlap
	UFUNCTION()
	void OnOverlapBegin(UPrimitiveComponent* OverlappedComp, AActor* OtherActor, UPrimitiveComponent* OtherComp, int32 OtherBodyIndex, bool bFromSweep, const FHitResult& SweepResult);
	void LaunchTargets();

private:
	TArray<AActor*> AffectedActors;
	FTimerHandle LaunchTimerHandle;

};
