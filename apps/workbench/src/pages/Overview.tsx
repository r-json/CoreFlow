import { BlueprintHero } from '../components/landing/BlueprintHero';
import { DeveloperExperienceBlack } from '../components/landing/DeveloperExperienceBlack';
import { HowItWorksStage } from '../components/landing/HowItWorksStage';
import { ProblemAndMetrics } from '../components/landing/ProblemAndMetrics';

export function Overview() {
  return (
    <div>
      <BlueprintHero />
      <ProblemAndMetrics />
      <HowItWorksStage />
      <DeveloperExperienceBlack />
    </div>
  );
}
