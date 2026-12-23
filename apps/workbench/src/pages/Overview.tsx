import { BlueprintHero } from '../components/landing/BlueprintHero';
import { DeveloperExperienceBlack } from '../components/landing/DeveloperExperienceBlack';
import { HowItWorksStage } from '../components/landing/HowItWorksStage';
import { OnboardingStrip } from '../components/landing/OnboardingStrip';
import { ProblemAndMetrics } from '../components/landing/ProblemAndMetrics';

export function Overview() {
  return (
    <div>
      <BlueprintHero />
      <OnboardingStrip />
      <ProblemAndMetrics />
      <HowItWorksStage />
      <DeveloperExperienceBlack />
    </div>
  );
}
