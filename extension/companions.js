// Original photos remain unchanged. SVG masks isolate their heads at render time.
// Attribution and licenses: credits.html. Character composition: CC BY-SA 4.0.
export const COMPANIONS = Object.freeze({
  'xiao-zhan': {
    name:'肖战',portrait:'assets/pets/xiao-zhan-photo.jpg',width:1280,height:1920,
    viewBox:'350 8 460 590',
    outline:'M369 270 C359 218 380 171 415 130 L396 125 L449 105 L436 96 L486 79 L476 68 L533 57 L550 36 L569 45 L614 13 L630 24 L656 13 L676 33 L680 14 L714 42 L739 45 Q800 99 798 157 Q800 209 763 252 L754 286 Q755 317 751 344 Q750 367 740 392 Q735 413 730 445 Q725 480 710 501 Q701 512 675 516 L675 558 Q593 605 469 554 L470 456 Q463 422 451 402 Q414 393 405 368 Q395 343 407 317 Q414 293 439 292 Q459 299 466 315 L472 282 Q440 294 419 276 Q397 273 389 289Z'
  },
  'wang-yibo': {
    name:'王一博',portrait:'assets/pets/wang-yibo-photo.jpg',width:850,height:1000,
    viewBox:'223 55 400 500',
    outline:'M233 230 C242 168 306 91 374 75 C405 65 426 81 441 88 C462 66 491 76 515 94 C567 113 599 158 605 201 L612 252 L602 282 C600 305 580 329 568 349 L563 381 C559 416 539 447 514 468 L504 483 L506 535 Q421 566 300 535 L298 433 C277 421 263 409 260 388 C238 366 237 349 242 327 C222 305 227 282 231 263Z'
  }
});
export function isCompanion(id) {return Object.hasOwn(COMPANIONS,id || '');}
export function pickCompanion() {
  const random=new Uint32Array(1);crypto.getRandomValues(random);
  return Object.keys(COMPANIONS)[random[0] % 2];
}
export function companionFor(occurrence) {
  if(isCompanion(occurrence.companion)) return occurrence.companion;
  const hash=[...String(occurrence.id)].reduce((value,ch)=>(value+ch.charCodeAt(0))>>>0,0);
  return Object.keys(COMPANIONS)[hash % 2];
}
