// Fill out your copyright notice in the Description page of Project Settings.

#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "GravityWellActor.generated.h"
class USphereComponent;

UCLASS()
class ABCD_API AGravityWellActor : public AActor
{
	GENERATED_BODY()
	
public:
	AGravityWellActor();
	// We need Tick for constant pull
	virtual void Tick(float DeltaTime) override;

protected:
	virtual void BeginPlay() override;

	UPROPERTY(VisibleAnywhere, Category = "Components")
	USphereComponent* FieldZone;

	UPROPERTY(EditAnywhere, Category = "Field Settings")
	float SuctionStrength = 5000.0f;

	UPROPERTY(EditAnywhere, Category = "Field Settings")
	float SpeedBoost = 1.5f;

	UFUNCTION()
	void OnOverlapBegin(UPrimitiveComponent* OverlappedComp, AActor* OtherActor, UPrimitiveComponent* OtherComp, int32 OtherBodyIndex, bool bFromSweep, const FHitResult& SweepResult);

	UFUNCTION()
	void OnOverlapEnd(UPrimitiveComponent* OverlappedComp, AActor* OtherActor, UPrimitiveComponent* OtherComp, int32 OtherBodyIndex);

private:
	TArray<AActor*> AffectedActors;

};
