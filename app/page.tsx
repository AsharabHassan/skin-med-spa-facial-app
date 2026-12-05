"use client";

import { AppProvider, useApp } from "@/lib/store";
import ScreenWrapper from "@/components/ScreenWrapper";
import LandingScreen from "@/components/screens/LandingScreen";
import CaptureScreen from "@/components/screens/CaptureScreen";
import AnalyzingScreen from "@/components/screens/AnalyzingScreen";
import GateScreen from "@/components/screens/GateScreen";
import PlanScreen from "@/components/screens/PlanScreen";
import QuestionsScreen from "@/components/screens/QuestionsScreen";

function ScreenRouter() {
  const { state } = useApp();

  const screens = {
    landing:   <LandingScreen />,
    capture:   <CaptureScreen />,
    questions: <QuestionsScreen />,
    analyzing: <AnalyzingScreen />,
    gate:      <GateScreen />,
    results:   <PlanScreen />,
  };

  return (
    <ScreenWrapper screenKey={state.screen}>
      {screens[state.screen] ?? <LandingScreen />}
    </ScreenWrapper>
  );
}

export default function Home() {
  return (
    <AppProvider>
      <ScreenRouter />
    </AppProvider>
  );
}
