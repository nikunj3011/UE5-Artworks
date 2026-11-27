#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "GravityAnchor.generated.h"

class UArrowComponent;

UCLASS()
class ABCD_API AGravityAnchor : public AActor
{
    GENERATED_BODY()

public:
    AGravityAnchor();

    UPROPERTY(EditInstanceOnly, Category = "Gravity Anchor")
    FString MapLabel = TEXT("Anchor");

    UPROPERTY(EditInstanceOnly, Category = "Gravity Anchor")
    int32 MapOrder = 0;

private:
    UPROPERTY(VisibleAnywhere, Category = "Gravity Anchor")
    TObjectPtr<UArrowComponent> SurfaceNormal;
};
