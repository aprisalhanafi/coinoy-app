import {changeAccountProfile,newAccountProfile,profileMessages} from '../domain/account-profile.js';
import {accountVault,failure} from './account-vault.js';

export const accountProfile=accountVault({
  table:'account_profiles',namespace:'account-profile',initial:newAccountProfile,apply:changeAccountProfile,
  invalid:profileMessages.invalid,capacity:profileMessages.capacity,
  conflict:failure(409,profileMessages.conflict,'profile_changed'),
});
