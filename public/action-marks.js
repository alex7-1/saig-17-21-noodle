// 用小店的实物区分补料、制作、交餐、结账和复购。
const scoop='<path d="M4 13h16l-2 12H6zM5 18h14M8 13c1-5 5-6 10-2m-5-3 8-6 3 3-7 6"/><path class="mark-fill" d="M20 14h3v3h3v3h-3v3h-3v-3h-3v-3h3z"/>'
const serve='<path d="M2 19h24l-4 4H6zM4 17c0-12 20-12 20 0M14 8V5m-2 0h4"/><path class="mark-line" d="m10 14 3 2 5-5"/>'
const cook='<path d="M3 14h21q-1 9-10 9T3 14Zm7 11h8M23 15l4-4M7 10c-4-3 4-4 0-7m6 7c-4-3 4-4 0-7m6 7c-4-3 4-4 0-7"/>'
const pay='<path d="M5 3h18v22l-3-2-3 2-3-2-3 2-3-2-3 2z"/><path class="mark-line" d="m10 7 4 5 4-5m-8 5h8m-8 4h8m-4-4v7"/>'
const repeat='<path d="M8 5h17v14M3 9h18v5a2 2 0 0 0 0 4v5H3v-5a2 2 0 0 0 0-4z"/><path class="mark-line" d="M8 16a4 4 0 1 1 2 3.5M7 13v3h3"/>'
const marks={supply:scoop,replenish:scoop,accept:cook,ready:serve,collect:serve,paid:pay,detail:repeat,preview:repeat}
export function actionMark(action){
 const paths=marks[action]
 return paths?'<svg class="action-mark" aria-hidden="true" viewBox="0 0 28 28" width="25" height="25" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">'+paths+'</svg>':''
}
