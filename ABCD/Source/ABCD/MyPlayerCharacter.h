#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Character.h"
#include "Logging/LogMacros.h"
#include "Blueprint/UserWidget.h"
#include "UInteractionWidget.h"
#include "MyPlayerCharacter.generated.h"

class USpringArmComponent;
class UCameraComponent;
class UInputMappingContext;
class UInputAction;
struct FInputActionValue;

UCLASS()
class ABCD_API AMyPlayerCharacter : public ACharacter
{
    GENERATED_BODY()

public:
    AMyPlayerCharacter();
    void ShowInteractionUI(FString Message);
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Stats")
    float Health = 1.0f;

    void TakeDamage(float Amount);

protected:
    virtual void SetupPlayerInputComponent(class UInputComponent* PlayerInputComponent) override;
    virtual void BeginPlay() override;
    virtual void Tick(float DeltaTime) override;

    /** Camera components */
    UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Camera")
    USpringArmComponent* CameraBoom;

    UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Camera")
    UCameraComponent* FollowCamera;

    /** Enhanced Input Assets (Assign these in a Blueprint child) */
    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Input")
    UInputMappingContext* DefaultMappingContext;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Input")
    UInputAction* MoveAction;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Input")
    UInputAction* LookAction;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Input")
    UInputAction* JumpAction;

    /** Movement Functions */
    virtual void Move(const FInputActionValue& Value);
    virtual void Look(const FInputActionValue& Value);

    UPROPERTY(EditAnywhere, Category = "UI")
    TSubclassOf<UUserWidget> InteractionWidgetClass;

    // The actual instance of the widget
    UPROPERTY()
    UUInteractionWidget* InteractionWidgetInstance;

    UPROPERTY(EditAnywhere, Category = "Glow Settings")
    class UMaterialParameterCollection* GlobalMaterialParameterCollection;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Input | Actions")
    class UInputAction* BlinkAction;

    UPROPERTY(EditAnywhere, Category = "Character | Abilities")
    float BlinkDistance = 800.f;

    UPROPERTY(EditAnywhere, Category = "Character | Visuals")
    class UNiagaraSystem* BlinkVFXAsset;

    // Blink functionality execution
    void ExecuteBlink();

    // Interaction Properties
    UPROPERTY(EditAnywhere, Category = "Input | Actions")
    class UInputAction* InteractAction;

    UPROPERTY(EditAnywhere, Category = "Character | Interaction")
    float InteractDistance = 300.0f;

    AActor* CurrentInteractableActor;

    void CheckForInteractable();
    void OnInteractPressed();
};
