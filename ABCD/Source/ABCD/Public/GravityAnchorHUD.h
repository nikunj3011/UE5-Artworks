#pragma once

#include "CoreMinimal.h"
#include "GameFramework/HUD.h"
#include "GravityAnchorHUD.generated.h"

UCLASS()
class ABCD_API AGravityAnchorHUD : public AHUD
{
    GENERATED_BODY()

public:
    virtual void DrawHUD() override;
};
