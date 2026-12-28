import {useState} from 'react';
import {Pressable, Text, View} from 'react-native';
import {Field, ui, usePalette} from '../../schedule/controls';
import {positions} from './playerDraft';

export function PositionPicker({sport,value,change,disabled}:{
	sport?:string; value:string; change:(v:string)=>void; disabled:boolean;
}) {
	const c=usePalette();
	const [expanded,toggle]=useState(false);
	return <View pointerEvents={disabled?'none':'auto'} style={{gap:8}}>
		<Field title="Position (optional)" value={value || 'Select position'} onPress={()=>toggle(!expanded)}/>
		{expanded && <View style={{backgroundColor:c.surface,borderRadius:14,paddingHorizontal:12}}>
			{positions(sport,value).map(item=><Pressable key={item} accessibilityRole="radio" disabled={disabled}
				accessibilityState={{checked:value===item}} onPress={()=>{change(item);toggle(false);}}
				style={{minHeight:46,justifyContent:'center'}}>
				<Text style={[ui.body,{color:value===item?c.action:c.text}]}>{item || 'No position'}</Text>
			</Pressable>)}
		</View>}
	</View>;
}
