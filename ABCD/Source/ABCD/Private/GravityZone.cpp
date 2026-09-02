#include "GravityZone.h"
#include "Components/BoxComponent.h"
#include "GameFramework/Character.h"
#include "GameFramework/CharacterMovementComponent.h"

AGravityZone::AGravityZone()
{
    ZoneCollider = CreateDefaultSubobject<UBoxComponent>(TEXT("ZoneCollider"));
    RootComponent = ZoneCollider;
    ZoneCollider->SetCollisionProfileName(TEXT("OverlapAllDynamic"));

    ZoneCollider->OnComponentBeginOverlap.AddDynamic(this, &AGravityZone::OnZoneEnter);
    ZoneCollider->OnComponentEndOverlap.AddDynamic(this, &AGravityZone::OnZoneLeave);
}

void AGravityZone::OnZoneEnter(UPrimitiveComponent* OverlappedComp, AActor* OtherActor, UPrimitiveComponent* OtherComp, int32 OtherBodyIndex, bool bFromSweep, const FHitResult& SweepResult)
{
    if (!OtherActor || OtherActor == this) return;

    // Case A: Is the entering body a Player or NPC Character?
    if (ACharacter* Character = Cast<ACharacter>(OtherActor))
    {
        Character->GetCharacterMovement()->GravityScale = 0.15f;
        return;
    }

    // Case B: Is the entering body a Simulate Physics Prop component?
    if (OtherComp && OtherComp->IsSimulatingPhysics())
    {
        TrackedPhysicsObjects.Add(OtherComp, OtherComp->GetLinearDamping());

        OtherComp->SetEnableGravity(true);
        OtherComp->AddForce(FVector(0, 0, -1) * 0.1);
        OtherComp->SetLinearDamping(FloatDamping);
    }
}

void AGravityZone::OnZoneLeave(UPrimitiveComponent* OverlappedComp, AActor* OtherActor, UPrimitiveComponent* OtherComp, int32 OtherBodyIndex)
{
    if (!OtherActor) return;

    if (ACharacter* Character = Cast<ACharacter>(OtherActor))
    {
        Character->GetCharacterMovement()->GravityScale = 1.0f;
        return;
    }

    if (OtherComp && TrackedPhysicsObjects.Contains(OtherComp))
    {
        OtherComp->SetEnableGravity(true);
        OtherComp->AddForce(FVector(0, 0, -1) * 0.1);
        OtherComp->SetLinearDamping(TrackedPhysicsObjects[OtherComp]);
        TrackedPhysicsObjects.Remove(OtherComp);
    }
}