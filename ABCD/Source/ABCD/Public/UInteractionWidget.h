// Fill out your copyright notice in the Description page of Project Settings.

#pragma once

#include "CoreMinimal.h"
#include "Blueprint/UserWidget.h"
#include "Components/TextBlock.h"
#include "UInteractionWidget.generated.h"

/**
 * 
 */
UCLASS()
class ABCD_API UUInteractionWidget : public UUserWidget
{
    GENERATED_BODY()
public:
    // meta = (BindWidget) automatically links this C++ variable 
    // to the UMG widget with the same name!
    UPROPERTY(meta = (BindWidget))
    class UTextBlock* HealthText;

    UPROPERTY(meta = (BindWidget))
    class UTextBlock* WinText;
    void UpdateHealth(float CurrentHealth);
    void SetWinStatus(bool bHasWon);
};