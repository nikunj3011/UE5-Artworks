// Fill out your copyright notice in the Description page of Project Settings.

#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "InverseFieldActor.generated.h"
class USphereComponent;

UCLASS()
class ABCD_API AInverseFieldActor : public AActor
{
	GENERATED_BODY()
	
public:	
	// Sets default values for this actor's properties
	AInverseFieldActor();

protected:
	// Component for the field
	UPROPERTY(VisibleAnywhere, Category = "Components")
	USphereComponent* FieldZone;

	// How much to multiply the speed (e.g., 2.0 = double speed)
	UPROPERTY(EditAnywhere, Category = "Field Settings")
	float SpeedMultiplier = 2.5f;

	// Strength of the inward pull
	UPROPERTY(EditAnywhere, Category = "Field Settings")
	float SuctionForce = 5000.0f;

	UFUNCTION()
	void OnOverlapBegin(UPrimitiveComponent* OverlappedComp, AActor* OtherActor, UPrimitiveComponent* OtherComp, int32 OtherBodyIndex, bool bFromSweep, const FHitResult& SweepResult);

	void PullAndReset();

private:
	TArray<AActor*> AffectedActors;
	FTimerHandle FieldTimerHandle;

};
