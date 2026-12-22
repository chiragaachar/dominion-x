import { project } from "./indicators";
import type { Bar, Study } from "./domain";
self.onmessage = ({
  data,
}: {
  data: {
    id: number;
    bars: Bar[];
    frame: string;
    studies: Study[];
    sources: Record<string, Bar[]>;
    end: number;
  };
}) => {
  const { id, bars, frame, studies, sources, end } = data;
  self.postMessage({
    id,
    results: studies.map((s) =>
      project(bars, frame, s, sources[s.frame] || [], end),
    ),
  });
};
