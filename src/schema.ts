import {HEADERS} from './model'

export const SCHEMA_VERSION=2
export const VOCABULARY_HEADERS=[...HEADERS,'Created At (ISO)','Updated At (ISO)'] as const
export const REVIEW_LOG_HEADERS=['Event ID','Vocabulary ID','Reviewed At (ISO)','Mode','Rating','Correct','Device ID','Algorithm Version','Question Type','Question ID','Response Time (ms)','Selected Answer','Correct Answer','Session ID'] as const
export const LEARNING_SETTINGS_HEADERS=['Schema Version','Algorithm','Daily New Limit','Desired Retention','Updated At (ISO)','Revision'] as const
export const FAVORITES_HEADERS=['Vocabulary ID','Favorite','Updated At (ISO)','Revision'] as const
export const STUDY_LISTS_HEADERS=['List ID','Name','Created At (ISO)','Updated At (ISO)','Revision','Deleted At (ISO)'] as const
export const STUDY_LIST_ITEMS_HEADERS=['List ID','Vocabulary ID','Added At (ISO)','Revision','Removed At (ISO)'] as const

export const SCHEMA_SHEETS={
  Vocabulary:VOCABULARY_HEADERS,
  'Review Logs':REVIEW_LOG_HEADERS,
  'Learning Settings':LEARNING_SETTINGS_HEADERS,
  Favorites:FAVORITES_HEADERS,
  'Study Lists':STUDY_LISTS_HEADERS,
  'Study List Items':STUDY_LIST_ITEMS_HEADERS,
} as const

export const DEFAULT_LEARNING_SETTINGS={schemaVersion:SCHEMA_VERSION,algorithm:'fsrs-v1',dailyNewLimit:15,desiredRetention:0.9,revision:1} as const
