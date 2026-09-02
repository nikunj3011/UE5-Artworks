#include "PhysicsImpactProp.h"
#include "Kismet/GameplayStatics.h"

APhysicsImpactProp::APhysicsImpactProp()
{
    MeshComp = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("MeshComp"));
    RootComponent = MeshComp;

    MeshComp->SetSimulatePhysics(true);
    MeshComp->SetCollisionProfileName(TEXT("PhysicsActor"));
}

void APhysicsImpactProp::BeginPlay()
{
    Super::BeginPlay();

    // Explicitly command the engine to monitor collision boundaries
    MeshComp->SetNotifyRigidBodyCollision(true);
    MeshComp->OnComponentHit.AddDynamic(this, &APhysicsImpactProp::OnPhysicsHit);
}

void APhysicsImpactProp::OnPhysicsHit(UPrimitiveComponent* HitComp, AActor* OtherActor, UPrimitiveComponent* OtherComp, FVector NormalImpulse, const FHitResult& Hit)
{
    if (!ThudSound || !HitComp) return;

    FVector MyVelocity = HitComp->GetComponentVelocity();
    FVector OtherVelocity = OtherComp ? OtherComp->GetComponentVelocity() : FVector::ZeroVector;

    // Check velocity difference between both colliding bodies
    float ImpactSpeed = (MyVelocity - OtherVelocity).Size();

    if (ImpactSpeed > MinImpactThreshold)
    {
        // Translate impulse speed directly to audio volume parameters
        float CalculatedVolume = ImpactSpeed * SoundVolumeMultiplier;
        CalculatedVolume = FMath::Clamp(CalculatedVolume, 0.1f, 4.0f);

        UGameplayStatics::PlaySoundAtLocation(GetWorld(), ThudSound, Hit.ImpactPoint, CalculatedVolume, 1.0f);
    }
}