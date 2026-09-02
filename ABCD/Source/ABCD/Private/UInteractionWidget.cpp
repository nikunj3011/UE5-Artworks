// Fill out your copyright notice in the Description page of Project Settings.


#include "UInteractionWidget.h"

void UUInteractionWidget::UpdateHealth(float CurrentHealth)
{
    if (HealthText)
    {
        // Convert float to percentage text (e.g., "Health: 85%")
        FString HealthString = FString::Printf(TEXT("Health: %.0f%%"), CurrentHealth * 100.f);
        HealthText->SetText(FText::FromString(HealthString));
    }
}

void UUInteractionWidget::SetWinStatus(bool bHasWon)
{
    if (WinText)
    {
        // Only show WinText when the player actually wins
        WinText->SetText(bHasWon ? FText::FromString(TEXT("MISSION COMPLETE")) : FText::FromString(TEXT("Lost")));

        // Optional: Change color to Gold for winning
        WinText->SetColorAndOpacity(FLinearColor(1.f, 0.8f, 0.f));
    }
}

