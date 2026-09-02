#include "InverseFieldActor.h"
#include "Components/SphereComponent.h"
#include "GameFramework/Character.h"
#include "GameFramework/CharacterMovementComponent.h"

AInverseFieldActor::AInverseFieldActor()
{
	FieldZone = CreateDefaultSubobject<USphereComponent>(TEXT("FieldZone"));
	RootComponent = FieldZone;
	FieldZone->SetSphereRadius(500.f);

	FieldZone->OnComponentBeginOverlap.AddDynamic(this, &AInverseFieldActor::OnOverlapBegin);
}

void AInverseFieldActor::OnOverlapBegin(UPrimitiveComponent* OverlappedComp, AActor* OtherActor, UPrimitiveComponent* OtherComp, int32 OtherBodyIndex, bool bFromSweep, const FHitResult& SweepResult)
{
	if (OtherActor && OtherActor != this && !AffectedActors.Contains(OtherActor))
	{
		AffectedActors.Add(OtherActor);

		// 1. INCREASE SPEED (The "Fast" part)
		if (ACharacter* Character = Cast<ACharacter>(OtherActor))
		{
			Character->GetCharacterMovement()->MaxWalkSpeed *= SpeedMultiplier;
		}
		else if (OtherComp && OtherComp->IsSimulatingPhysics())
		{
			// Reduce damping to make physics objects slide faster/easier
			OtherComp->SetLinearDamping(0.0f);
			// Give it an initial velocity boost toward the center
			FVector BoostDir = GetActorLocation() - OtherActor->GetActorLocation();
			OtherComp->AddImpulse(BoostDir.GetSafeNormal() * 500.0f, NAME_None, true);
		}

		// 2. Start Suction Timer (The "Come Close" part)
		if (!GetWorldTimerManager().IsTimerActive(FieldTimerHandle))
		{
			// Pull occurs after a short delay (e.g., 2 seconds)
			float PullDelay = 2.0f;
			GetWorld()->GetTimerManager().SetTimer(FieldTimerHandle, this, &AInverseFieldActor::PullAndReset, PullDelay, false);
		}
	}
}

void AInverseFieldActor::PullAndReset()
{
	for (AActor* Actor : AffectedActors)
	{
		if (Actor)
		{
			// Calculate direction toward the center of the field
			FVector PullDir = GetActorLocation() - Actor->GetActorLocation();

			if (ACharacter* Character = Cast<ACharacter>(Actor))
			{
				// Reset speed back to normal
				Character->GetCharacterMovement()->MaxWalkSpeed /= SpeedMultiplier;

				// Launch toward the center
				Character->LaunchCharacter(PullDir.GetSafeNormal() * SuctionForce, true, true);
			}
			else if (UPrimitiveComponent* RootComp = Cast<UPrimitiveComponent>(Actor->GetRootComponent()))
			{
				// Reset physics damping
				RootComp->SetLinearDamping(0.01f);
				// Slam physics objects into the center
				RootComp->AddImpulse(PullDir.GetSafeNormal() * SuctionForce, NAME_None, true);
			}
		}
	}

	AffectedActors.Empty();
}