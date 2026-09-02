// Fill out your copyright notice in the Description page of Project Settings.


#include "InteractableSphere.h"
#include "Kismet/GameplayStatics.h"
#include "MyPlayerCharacter.h"
#include "NiagaraComponent.h"
#include "NiagaraFunctionLibrary.h"

// Sets default values
AInteractableSphere::AInteractableSphere()
{
    PrimaryActorTick.bCanEverTick = true;
    // 1. Setup Collision
    CollisionComp = CreateDefaultSubobject<USphereComponent>(TEXT("SphereComp"));
    CollisionComp->InitSphereRadius(100.0f);
    CollisionComp->SetCollisionProfileName(TEXT("Trigger"));
    RootComponent = CollisionComp;

    // 2. Setup Mesh
    MeshComp = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("MeshComp"));
    MeshComp->SetupAttachment(RootComponent);
    MeshComp->SetSimulatePhysics(true); // Enable physics for jumping

    ParticleSystem = CreateDefaultSubobject<UNiagaraComponent>(TEXT("Particles"));
    ParticleSystem->SetupAttachment(RootComponent);

    // 3. Bind the overlap event
    CollisionComp->OnComponentBeginOverlap.AddDynamic(this, &AInteractableSphere::OnOverlapBegin);
}

void AInteractableSphere::OnOverlapBegin(UPrimitiveComponent* OverlappedComp, AActor* OtherActor, UPrimitiveComponent* OtherComp, int32 OtherBodyIndex, bool bFromSweep, const FHitResult& SweepResult)
{
    if (OtherActor)
    {
        // This will print the name of the object to the top-left of your screen
        GEngine->AddOnScreenDebugMessage(-1, 5.f, FColor::Cyan,
            FString::Printf(TEXT("Hit by: %s"), *OtherActor->GetName()));
    }
    // 1. Cast to your specific player class to access its functions
    AMyPlayerCharacter* Player = Cast<AMyPlayerCharacter>(OtherActor);
    if (Player)
    {
        Player->TakeDamage(0.1f); // Reduce health by 10%
        // 2. Call the UI function we created in the Player class
        // This replaces the green debug text with a real UI Widget
        Player->ShowInteractionUI(TEXT("ITEM PICKED UP!"));

        // 3. Play Sound
        if (InteractionSound)
        {
            UGameplayStatics::PlaySoundAtLocation(this, InteractionSound, GetActorLocation());
        }

        // 4. Spawn the reward/effect
       /* if (ItemToSpawn)
        {
            GetWorld()->SpawnActor<AActor>(ItemToSpawn, GetActorLocation() + FVector(0, 0, 100), FRotator::ZeroRotator);
        }*/

        // 5. Destroy the sphere
        //Destroy();
    }
}

void AInteractableSphere::SphereJump()
{
    // JUMP: Apply an upward impulse
    MeshComp->AddImpulse(FVector(0.f, 0.f, JumpForce), NAME_None, true);
}

// Called when the game starts or when spawned
void AInteractableSphere::BeginPlay()
{
	Super::BeginPlay();
    GetWorldTimerManager().SetTimer(JumpTimerHandle, this, &AInteractableSphere::SphereJump, 2.0f, true);
}

// Called every frame
void AInteractableSphere::Tick(float DeltaTime)
{
	Super::Tick(DeltaTime);
}


