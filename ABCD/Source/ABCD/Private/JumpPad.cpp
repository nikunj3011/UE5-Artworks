#include "JumpPad.h"
#include "Components/BoxComponent.h"
#include "GameFramework/Character.h"

AJumpPad::AJumpPad()
{
    // Setup the Mesh
    PadMesh = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("PadMesh"));
    RootComponent = PadMesh;

    // Setup the Trigger
    TriggerBox = CreateDefaultSubobject<UBoxComponent>(TEXT("TriggerBox"));
    TriggerBox->SetupAttachment(RootComponent);

    // Set the trigger size and bind the overlap event
    TriggerBox->SetBoxExtent(FVector(50.f, 50.f, 50.f));
    TriggerBox->OnComponentBeginOverlap.AddDynamic(this, &AJumpPad::OnPadOverlap);
}

void AJumpPad::OnPadOverlap(UPrimitiveComponent* OverlappedComp, AActor* OtherActor, UPrimitiveComponent* OtherComp, int32 OtherBodyIndex, bool bFromSweep, const FHitResult& SweepResult)
{
    if (!OtherActor || OtherActor == this) return;
    FVector LaunchDir = (GetActorUpVector() * LaunchStrength) + (GetActorForwardVector() * 500.f);
    //FVector LaunchDir = FVector(0.f, 0.f, LaunchStrength);
    // A. Handle Characters (Player/AI)
    if (ACharacter* Character = Cast<ACharacter>(OtherActor))
    {
        // LaunchCharacter works perfectly for anything using CharacterMovementComponent
        Character->LaunchCharacter(LaunchDir, false, true);
        return;
    }

    // B. Handle Physics Objects (Cubes/Spheres)
    UPrimitiveComponent* RootPrimitive = Cast<UPrimitiveComponent>(OtherActor->GetRootComponent());
    if (RootPrimitive && RootPrimitive->IsSimulatingPhysics())
    {
        // AddImpulse with VelocityChange=true treats everything equally regardless of weight
        RootPrimitive->AddImpulse(LaunchDir, NAME_None, true);
    }
}