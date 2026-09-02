// Fill out your copyright notice in the Description page of Project Settings.

#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "Components/SphereComponent.h"
#include "InteractableSphere.generated.h"

UCLASS(Blueprintable)
class ABCD_API AInteractableSphere : public AActor
{
	GENERATED_BODY()
	
public:	
	// Sets default values for this actor's properties
	AInteractableSphere();
    // The visual sphere
    UPROPERTY(VisibleAnywhere)
    UStaticMeshComponent* MeshComp;

    // The collision trigger
    UPROPERTY(VisibleAnywhere)
    USphereComponent* CollisionComp;

    // Assets to use
    UPROPERTY(EditAnywhere, Category = "Effects")
    class USoundBase* InteractionSound;

    UPROPERTY(EditAnywhere, Category = "Effects")
    TSubclassOf<AActor> ItemToSpawn;

    UPROPERTY(VisibleAnywhere)
    class UNiagaraComponent* ParticleSystem; // Using Niagara for particles

    UPROPERTY(EditAnywhere, Category = "Movement")
    float RotationSpeed = 100.f;

    UPROPERTY(EditAnywhere, Category = "Movement")
    float JumpForce = 500.f;

    // Function to handle the "Jump" logic
    void SphereJump();
    FTimerHandle JumpTimerHandle;

    // The function that runs on overlap
    UFUNCTION()
    void OnOverlapBegin(UPrimitiveComponent* OverlappedComp, AActor* OtherActor, UPrimitiveComponent* OtherComp, int32 OtherBodyIndex, bool bFromSweep, const FHitResult& SweepResult);
protected:
	// Called when the game starts or when spawned
	virtual void BeginPlay() override;

public:	
	// Called every frame
	virtual void Tick(float DeltaTime) override;

};
