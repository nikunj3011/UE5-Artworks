#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Character.h"
#include "BlinkCharacter.generated.h"

UCLASS()
class ABCD_API ABlinkCharacter : public ACharacter
{
    GENERATED_BODY()

public:
    ABlinkCharacter();

protected:
    virtual void SetupPlayerInputComponent(class UInputComponent* PlayerInputComponent) override;

    // --- Enhanced Input ---
    UPROPERTY(EditAnywhere, Category = "Blink | Input")
    class UInputAction* BlinkAction;

    // --- Blink Mechanics ---
    UPROPERTY(EditAnywhere, Category = "Blink | Settings")
    float BlinkDistance = 800.f;

    // --- Visual Effects ---
    UPROPERTY(EditAnywhere, Category = "Blink | VFX")
    class UNiagaraSystem* BlinkVFXAsset;

    // The core execution function
    void ExecuteBlink();
};