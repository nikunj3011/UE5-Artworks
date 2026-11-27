#include "GravityAnchorHUD.h"

#include "Engine/Canvas.h"
#include "GravityAnchor.h"
#include "GravityCubeCharacter.h"

namespace
{
    FVector2D ProjectMapPosition(const FVector& Position)
    {
        return FVector2D(Position.X - Position.Y, (Position.X + Position.Y) * 0.5 - Position.Z);
    }
}

void AGravityAnchorHUD::DrawHUD()
{
    Super::DrawHUD();
    const AGravityCubeCharacter* Cube = Cast<AGravityCubeCharacter>(GetOwningPawn());
    if (!Cube || !Canvas)
    {
        return;
    }

    const auto& Anchors = Cube->GetAnchors();
    const int32 SelectedIndex = Cube->GetSelectedAnchorIndex();
    const AGravityAnchor* Selected = Anchors.IsValidIndex(SelectedIndex) ? Anchors[SelectedIndex].Get() : nullptr;
    const FLinearColor Accent(0.3f, 0.9f, 1.f);
    const FLinearColor Panel(0.02f, 0.03f, 0.05f, 0.9f);
    const FString Destination = Selected ? Selected->MapLabel : TEXT("No anchors");
    const AGravityAnchor* Nearby = Cube->FindNearbyGravityAnchor();

    DrawRect(Panel, 16.f, 16.f, 360.f, 88.f);
    DrawText(FString::Printf(TEXT("Q Teleport   M Map   Shift Dash (%d/2)"), Cube->GetDashCharges()),
        FLinearColor::White, 26.f, 24.f);
    DrawText(FString::Printf(TEXT("%d  %s"), Selected ? SelectedIndex + 1 : 0, *Destination), Accent, 26.f, 44.f);
    DrawText(Nearby ? FString::Printf(TEXT("Tab  Switch gravity to %s"), *Nearby->MapLabel)
        : TEXT("Tab  Select teleport destination"), Nearby ? Accent : FLinearColor::White, 26.f, 64.f);
    if (!Cube->GetTeleportStatus().IsEmpty())
    {
        DrawText(Cube->GetTeleportStatus(), FLinearColor(1.f, 0.7f, 0.4f), 26.f, 84.f);
    }

    if (!Cube->IsAnchorMapOpen())
    {
        return;
    }

    const FVector2D Player = ProjectMapPosition(Cube->GetActorLocation());
    FBox2D Bounds(ForceInit);
    Bounds += Player;
    for (const auto& Entry : Anchors)
    {
        if (const AGravityAnchor* Anchor = Entry.Get())
        {
            Bounds += ProjectMapPosition(Anchor->GetActorLocation());
        }
    }

    const double Width = FMath::Max(1., FMath::Min(360., Canvas->SizeX - 32.));
    const double Height = FMath::Max(1., FMath::Min(250., Canvas->SizeY - 120.));
    const FVector2D MapCenter(16. + Width * 0.5, 114. + Height * 0.5);
    const FVector2D Extents = Bounds.GetSize();
    const double Scale = FMath::Min(Width / FMath::Max(Extents.X + 200., 1.),
        Height / FMath::Max(Extents.Y + 200., 1.)) * 0.8;
    const auto ToScreen = [&](const FVector2D& Point)
    {
        return MapCenter + (Point - Bounds.GetCenter()) * Scale;
    };

    DrawRect(Panel, 16.f, 114.f, Width, Height);
    DrawText(TEXT("Teleport destinations"), FLinearColor::White, 26.f, 122.f);
    for (int32 Index = 0; Index < Anchors.Num(); ++Index)
    {
        if (const AGravityAnchor* Anchor = Anchors[Index].Get())
        {
            const FVector Position = Anchor->GetActorLocation();
            const FVector2D Point = ToScreen(ProjectMapPosition(Position));
            const FVector2D Normal = (ProjectMapPosition(Anchor->GetActorUpVector())).GetSafeNormal();
            const FLinearColor Color = Index == SelectedIndex ? Accent : FLinearColor::White;
            DrawLine(Point.X, Point.Y, Point.X + Normal.X * 12., Point.Y + Normal.Y * 12., Color, 1.f);
            DrawRect(Color, Point.X - 2., Point.Y - 2., 4.f, 4.f);
            DrawText(FString::FromInt(Index + 1), Color, Point.X + 5., Point.Y - 8.);
        }
    }

    const FVector2D PlayerPoint = ToScreen(Player);
    DrawRect(FLinearColor::Yellow, PlayerPoint.X - 2., PlayerPoint.Y - 2., 4.f, 4.f);
    DrawText(TEXT("You"), FLinearColor::Yellow, PlayerPoint.X + 5., PlayerPoint.Y + 3.);
}
