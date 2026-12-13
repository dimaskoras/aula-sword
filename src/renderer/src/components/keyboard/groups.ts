export const ruLegends: Record<number,string>=Object.fromEntries(
  [...'ФИСВУАПРШОЛДЬТЩЗЙКЫЕГМЦЧНЯ'].map((letter,i)=>[i+4,letter])
);
Object.assign(ruLegends,{47:'Х',48:'Ъ',51:'Ж',52:'Э',53:'Ё',54:'Б',55:'Ю',56:'.'});
export const stripColor=(mode=32)=>({32:'#25efcb',33:'#ff3434',34:'#409aff',35:'#c15aff',36:'#333'}[mode]??'#333');
export const groups: Record<string, (code: number) => boolean> = {
  Все: () => true,
  WASD: (c) => [26, 4, 22, 7].includes(c),
  Стрелки: (c) => c >= 79 && c <= 82,
  'F-ряд': (c) => c >= 58 && c <= 69,
  Цифры: (c) => c >= 30 && c <= 39,
};
