// Fill out your copyright notice in the Description page of Project Settings.


#include "FieldTrapActor.h"
#include "Components/SphereComponent.h"
#include "GameFramework/Character.h"
#include "GameFramework/CharacterMovementComponent.h"
#include "Kismet/GameplayStatics.h"

// Sets default values
AFieldTrapActor::AFieldTrapActor()
{
	TrapZone = CreateDefaultSubobject<USphereComponent>(TEXT("TrapZone"));
	RootComponent = TrapZone;
	TrapZone->SetSphereRadius(300.f);

	// Bind the overlap event
	TrapZone->OnComponentBeginOverlap.AddDynamic(this, &AFieldTrapActor::OnOverlapBegin);
}

void AFieldTrapActor::BeginPlay()
{
	Super::BeginPlay();
}

void AFieldTrapActor::OnOverlapBegin(UPrimitiveComponent* OverlappedComp, AActor* OtherActor, UPrimitiveComponent* OtherComp, int32 OtherBodyIndex, bool bFromSweep, const FHitResult& SweepResult) {
	if (OtherActor && OtherActor != this && !AffectedActors.Contains(OtherActor))
	{
		AffectedActors.Add(OtherActor);

		// 1. Apply Slow Effect
		if (ACharacter* Character = Cast<ACharacter>(OtherActor))
		{
			Character->GetCharacterMovement()->MaxWalkSpeed *= SlowModifier;
		}
		else if (OtherComp && OtherComp->IsSimulatingPhysics())
		{
			OtherComp->SetLinearDamping(10.f); // Slows physics objects
		}

		// 2. Start Timer if not already running
		if (!GetWorldTimerManager().IsTimerActive(LaunchTimerHandle))
		{
			GetWorld()->GetTimerManager().SetTimer(LaunchTimerHandle, this, &AFieldTrapActor::LaunchTargets, LaunchDelay, false);
		}
	}
}

void AFieldTrapActor::LaunchTargets()
{
	for (AActor* Actor : AffectedActors)
	{
		if (Actor)
		{
			// Reset speed/damping before launching
			if (ACharacter* Character = Cast<ACharacter>(Actor))
			{
				Character->GetCharacterMovement()->MaxWalkSpeed /= SlowModifier;

				// Launch Character
				FVector LaunchDir = Actor->GetActorLocation() - GetActorLocation();
				LaunchDir.Normalize();
				Character->LaunchCharacter(LaunchDir * LaunchForce, true, true);
			}
			else if (UPrimitiveComponent* RootComp = Cast<UPrimitiveComponent>(Actor->GetRootComponent()))
			{
				RootComp->SetLinearDamping(0.01f);
				RootComp->AddImpulse((Actor->GetActorLocation() - GetActorLocation()).GetSafeNormal() * LaunchForce, NAME_None, true);
			}
		}
	}

	// Clear the list for the next cycle
	AffectedActors.Empty();
}