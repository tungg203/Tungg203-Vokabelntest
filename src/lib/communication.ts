import { scenes, type Scene } from './scenes';
import { supabase } from './supabase';

export type Group = Pick<Scene,'level'|'topic'> & {
  activity: number;
  first_position: number;
  total: number;
};
export type Lesson = Pick<Group,'level'|'topic'> & {
  position: number;
  payload: string[];
};

export const originals = scenes.map((s,i) => ({
  level:s.level, topic:s.topic, first_position:i+1, total:1,
}));

export function originalLesson(mode:number, position:number): Lesson | undefined {
  const s = scenes[position - 1];
  if (!s) return;
  const payload = mode === 0 ? s.translate : mode === 1
    ? [s.pattern, s.usage, ...s.example, ...s.apply] : s.reply;
  return { position, payload, topic:s.topic, level:s.level };
}

export async function loadGroup(mode:number, topic:string, level:string, signal:AbortSignal) {
  const {data, error} = await supabase.from('communication_lessons')
    .select('position,level,topic,payload').eq('activity',mode).eq('topic',topic)
    .eq('level',level).order('position').abortSignal(signal);
  if (error || !data?.length || data.some(r => !Array.isArray(r.payload) ||
    r.payload.length !== [3,6,4][mode] || r.payload.some((v:unknown) => typeof v !== 'string'))) {
    throw new Error('Không tải được bài tập.');
  }
  return data as Lesson[];
}
