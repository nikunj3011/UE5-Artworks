#include "GravityAnchor.h"

#include "Components/ArrowComponent.h"

AGravityAnchor::AGravityAnchor()
{
    RootComponent = CreateDefaultSubobject<USceneComponent>(TEXT("Surface"));
    SurfaceNormal = CreateDefaultSubobject<UArrowComponent>(TEXT("SurfaceNormal"));
    SurfaceNormal->SetupAttachment(RootComponent);
    SurfaceNormal->SetRelativeRotation(FRotator(90.0, 0.0, 0.0));
}
