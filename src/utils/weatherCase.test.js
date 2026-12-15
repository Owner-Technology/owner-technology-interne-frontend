import {test} from 'node:test';
import assert from 'node:assert/strict';
import {WEATHER,WEATHER_LEVELS,QUALIFICATION_FIELDS,weatherPresentation,weatherFilter,qualificationComplete,weatherRatingLabel} from './weatherCase.js';
test('CEO scale and legacy meanings',()=>{
 assert.deepEqual(WEATHER_LEVELS,[5,4,3,2]);assert.deepEqual(Object.keys(WEATHER).map(Number).sort(),[2,3,4,5]);
 assert.deepEqual(WEATHER_LEVELS.map(n=>WEATHER[n].label),['Satisfait','À surveiller','Mécontent','Critique']);
 assert.equal(weatherPresentation(4).label,'Satisfait');
 assert.equal(weatherPresentation(4,{version:2}).label,'À surveiller');
 assert.equal(weatherPresentation(1).label,'Critique');
 assert.equal(weatherFilter(4),'5');assert.equal(weatherFilter(4,{version:2}),'4');
 assert.equal(QUALIFICATION_FIELDS[2][1],'Action à envisager');
 for(const n of [1,2,3]){assert.equal(qualificationComplete(n,{reason:'a',expectation:'b',actions:' '}),false);assert.equal(qualificationComplete(n,{reason:'a',expectation:'b',actions:'c'}),true);}
 assert.equal(qualificationComplete(5,null),true);
});

test('historical ratings cannot be confused with the current scale',()=>{
 assert.equal(weatherRatingLabel(4),'Satisfait · ancienne échelle 4/5');
 assert.equal(weatherRatingLabel(4,{version:2}),'4/5 · À surveiller');
 assert.equal(weatherRatingLabel(1),'Critique · ancienne échelle 1/5');
 assert.equal(weatherRatingLabel(2,{version:2}),'2/5 · Critique');
 assert.equal(weatherRatingLabel(null),'À noter');
});

test('le niveau 1 « Résiliation » est retiré : une note 1 restante se lit Critique',()=>{
 assert.equal(JSON.stringify(WEATHER).includes('Résiliation'),false);
 assert.equal(weatherPresentation(1,{version:2}).label,'Critique');
 assert.equal(weatherFilter(1,{version:2}),'2');
 assert.equal(weatherRatingLabel(1,{version:2}),'2/5 · Critique');
});
