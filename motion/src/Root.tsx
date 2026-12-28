import React from 'react';
import {Composition} from 'remotion';
import {film as chemvibe} from './films/chemvibe';

const films = [chemvibe];

export const Root: React.FC = () => (
  <>
    {films.map((f) => (
      <Composition key={f.id} id={f.id} component={f.component} fps={f.fps} width={f.width} height={f.height} durationInFrames={f.durationInFrames} defaultProps={f.defaultProps} />
    ))}
  </>
);
