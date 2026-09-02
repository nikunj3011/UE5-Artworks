#include "GravityWellActor.h"
#include "Components/SphereComponent.h"
#include "GameFramework/Character.h"
#include "GameFramework/CharacterMovementComponent.h"

AGravityWellActor::AGravityWellActor()
{
	PrimaryActorTick.bCanEverTick = true; // Enable Tick

	FieldZone = CreateDefaultSubobject<USphereComponent>(TEXT("FieldZone"));
	RootComponent = FieldZone;
	FieldZone->SetSphereRadius(600.f);

	// Bind both Begin and End overlap
	FieldZone->OnComponentBeginOverlap.AddDynamic(this, &AGravityWellActor::OnOverlapBegin);
	FieldZone->OnComponentEndOverlap.AddDynamic(this, &AGravityWellActor::OnOverlapEnd);
}

void AGravityWellActor::BeginPlay()
{
	Super::BeginPlay();
}

void AGravityWellActor::Tick(float DeltaTime)
{
	Super::Tick(DeltaTime);

	FVector Center = GetActorLocation();

	for (AActor* Actor : AffectedActors)
	{
		if (!Actor) continue;

		FVector PullDirection = Center - Actor->GetActorLocation();
		PullDirection.Normalize();

		if (ACharacter* Character = Cast<ACharacter>(Actor))
		{
			// 1. Get current movement component
			UCharacterMovementComponent* MoveComp = Character->GetCharacterMovement();

			// 2. Direct Velocity Adjustment 
			// We add a small amount of velocity toward the center every frame.
			// SuctionStrength should be around 500.0f - 1000.0f for this method.
			FVector NewVelocity = MoveComp->Velocity + (PullDirection * SuctionStrength * DeltaTime);
			MoveComp->Velocity = NewVelocity;

			// Optional: If they are on the ground, friction might stop them.
			// This "nudges" them to ensure they move.
			Character->AddMovementInput(PullDirection, 0.5f);
		}
		else if (UPrimitiveComponent* RootComp = Cast<UPrimitiveComponent>(Actor->GetRootComponent()))
		{
			// Standard physics objects
			RootComp->AddForce(PullDirection * SuctionStrength * 1000.0f);
		}
	}
}

void AGravityWellActor::OnOverlapBegin(UPrimitiveComponent* OverlappedComp, AActor* OtherActor, UPrimitiveComponent* OtherComp, int32 OtherBodyIndex, bool bFromSweep, const FHitResult& SweepResult)
{
	if (OtherActor && OtherActor != this && !AffectedActors.Contains(OtherActor))
	{
		AffectedActors.Add(OtherActor);

		// Speed Boost on entry
		if (ACharacter* Character = Cast<ACharacter>(OtherActor))
		{
			Character->GetCharacterMovement()->MaxWalkSpeed *= SpeedBoost;
		}
	}
}

void AGravityWellActor::OnOverlapEnd(UPrimitiveComponent* OverlappedComp, AActor* OtherActor, UPrimitiveComponent* OtherComp, int32 OtherBodyIndex)
{
	if (OtherActor && AffectedActors.Contains(OtherActor))
	{
		// Restore speed on exit
		if (ACharacter* Character = Cast<ACharacter>(OtherActor))
		{
			Character->GetCharacterMovement()->MaxWalkSpeed /= SpeedBoost;
		}

		AffectedActors.Remove(OtherActor);
	}
}